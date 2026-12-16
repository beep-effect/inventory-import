/**
 * The PDF tools service: `rsvg-convert` SVG to PDF, pdf-lib structure inspection, poppler `pdftoppm` page rasters
 * measured without leaving the driver, and the markup-reading verbs a review round needs (text blocks with their
 * rectangles, raster ink coverage between two pages, annotation objects).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { PDFDocument } from "pdf-lib"

import type { CommandFailedError, CommandOutputError } from "@beep/commands/Run"
import { CommandFailureKind, Run } from "@beep/commands/Run"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { PdfToolsErrorReason } from "./PdfTools.errors.ts"
import { PdfToolsError } from "./PdfTools.errors.ts"
import type {
  InkCoverage,
  PdfAnnotation,
  PdfStructure,
  PdfVersion,
  RasterMetrics,
  TextBlock
} from "./PdfToolsModels.schema.ts"
import {
  InkCoverageRequest,
  PageTextRequest,
  PdfToolsConfig,
  PinnedFontconfigRequest,
  PngRequest,
  RasterRequest,
  SvgToPdfRequest,
  SvgToPdfResult
} from "./PdfToolsModels.schema.ts"
import { pinnedFontconfig } from "./PinnedFontconfig.rules.ts"
import { inkCoverageOf } from "./internal/coverage.ts"
import { $I } from "./internal/identity.ts"
import { measureP6 } from "./internal/ppm.ts"
import { annotationsOf, structureOf } from "./internal/structure.ts"
import { parseBboxLayout } from "./internal/words.ts"

/** An SVG to PDF request checked again on its type side, so a value built without checks is still refused. */
const CheckedSvgToPdfRequest = S.toType(SvgToPdfRequest).pipe(
  $I.annotate("CheckedSvgToPdfRequest", { description: "An SVG to PDF request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A raster request checked again on its type side. */
const CheckedRasterRequest = S.toType(RasterRequest).pipe(
  $I.annotate("CheckedRasterRequest", { description: "A raster request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A PNG request checked again on its type side. */
const CheckedPngRequest = S.toType(PngRequest).pipe(
  $I.annotate("CheckedPngRequest", { description: "A PNG request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** A page-text request checked again on its type side. */
const CheckedPageTextRequest = S.toType(PageTextRequest).pipe(
  $I.annotate("CheckedPageTextRequest", { description: "A page-text request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** An ink-coverage request checked again on its type side. */
const CheckedInkCoverageRequest = S.toType(InkCoverageRequest).pipe(
  $I.annotate("CheckedInkCoverageRequest", { description: "An ink-coverage request checked again on its type side." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** The luma at or below which a pixel counts as ink when two pages are compared for coverage. */
const COVERAGE_INK_MAX_LUMA = 128

/** Each tool stream is captured up to 256 MiB: the `-bbox-layout` XHTML of a long PDF outgrows the kit's 16 MiB. */
const PER_STREAM_CAPTURE_CEILING_BYTES = 256 * 1024 * 1024

const encoder = new TextEncoder()
const oneCharPerByteDecoder = new TextDecoder("latin1")

/** The `%PDF-1.x` header line rsvg-convert writes; a run over several pages is stamped with the requested version. */
const pdfHeader = /^%PDF-1\.\d/

/** Whitespace at either edge of a text, line breaks included. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/** rsvg-convert takes a versioned format for a single page only; several pages are written as plain `pdf`. */
const rsvgFormatOf = (request: SvgToPdfRequest): string => {
  const singlePage = A.length(request.svgPaths) === 1
  return singlePage ? `pdf${request.pdfVersion}` : "pdf"
}

/** Relabel a PDF's header line with the requested version, if the bytes open with one. */
const stampHeader =
  (version: PdfVersion) =>
  (bytes: Uint8Array): O.Option<Uint8Array> => {
    if (!pdfHeader.test(oneCharPerByteDecoder.decode(bytes.subarray(0, 8)))) return O.none()
    const stamped = Uint8Array.from(bytes)
    stamped.set(encoder.encode(`%PDF-${version}`), 0)
    return O.some(stamped)
  }

/**
 * The PDF tools driver's operations.
 *
 * **Details**
 *
 * `pageText` returns the raw, non-layout text of one page: layout mode pads lines with leading spaces, which defeats a
 * whole-line match. `pageWords` reads `pdftotext -bbox-layout`, which keeps side-by-side callouts apart where
 * `-layout` merges them into one line. `inkCoverage` renders both pages without anti-aliasing, so an edge is ink or
 * paper, never a gray that one export draws darker than the other.
 *
 * **Gotchas**
 *
 * Each tool stream is captured up to 256 MiB; a larger stream fails with `ToolFailed`. A tool that times out is
 * stopped and fails with `ToolFailed`. `inspect` looks at no more than 128 `/ObjStm` and `/XRef` names, names inside
 * stream data included, when it searches the file for object and cross-reference streams; past that it reports
 * `containerDiscovery: "LimitReached"` and still returns the structure.
 *
 * @category services
 */
export interface PdfToolsShape {
  /** Every annotation object on every page, in page order. */
  readonly annotations: (pdfPath: string) => Effect.Effect<ReadonlyArray<PdfAnnotation>, PdfToolsError>
  /** How much of a base page's ink a marked page covers. */
  readonly inkCoverage: (request: InkCoverageRequest) => Effect.Effect<InkCoverage, PdfToolsError>
  /** The structural facts of a PDF file. */
  readonly inspect: (pdfPath: string) => Effect.Effect<PdfStructure, PdfToolsError>
  /** Rasterise one page and measure its ink. */
  readonly measurePage: (request: RasterRequest) => Effect.Effect<RasterMetrics, PdfToolsError>
  /** The raw text of one page. */
  readonly pageText: (request: PageTextRequest) => Effect.Effect<string, PdfToolsError>
  /** The text blocks of one page with their rectangles. */
  readonly pageWords: (request: PageTextRequest) => Effect.Effect<ReadonlyArray<TextBlock>, PdfToolsError>
  /** Render one page to a PNG file and give back its path. */
  readonly renderPng: (request: PngRequest) => Effect.Effect<string, PdfToolsError>
  /** Convert SVG pages into one PDF. */
  readonly svgToPdf: (request: SvgToPdfRequest) => Effect.Effect<SvgToPdfResult, PdfToolsError>
}

/** A run that failed, the tool it ran, what it was doing, and the timeout it ran under. */
interface ToolFailure {
  readonly error: CommandFailedError | CommandOutputError
  readonly executable: string
  readonly what: string
  readonly timeoutMillis: number
}

const toolFailure = (failure: ToolFailure): PdfToolsError =>
  Match.value(failure.error).pipe(
    Match.tag("CommandOutputError", (tooLarge) =>
      PdfToolsError.fromUnknown({
        reason: "ToolFailed",
        message: `${failure.executable} produced more output than the capture limit while ${failure.what}.`,
        cause: tooLarge
      })
    ),
    Match.tag("CommandFailedError", (failed) =>
      CommandFailureKind.is.Timeout(failed.kind)
        ? PdfToolsError.make({
            reason: "ToolFailed",
            message: `${failure.executable} timed out after ${failure.timeoutMillis} ms while ${failure.what}.`
          })
        : PdfToolsError.fromUnknown({
            reason: "ToolUnavailable",
            message: `Failed to run ${failure.executable}; is it installed?`,
            cause: failed.cause
          })
    ),
    Match.exhaustive
  )

/** One tool run: the executable, its arguments, the variables it adds, and what it is doing, for messages. */
interface ToolRun {
  readonly executable: string
  readonly args: ReadonlyArray<string>
  readonly env: Readonly<Record<string, string>>
  readonly what: string
}

/** One page to rasterise into a PPM under a path prefix. */
interface Rasterise {
  readonly pdfPath: string
  readonly page: number
  readonly dpi: number
  readonly antiAlias: boolean
  readonly prefix: string
}

/** The failure a cause becomes, for a reason and the message that says what was being done. */
const failureFor =
  (reason: PdfToolsErrorReason) =>
  (message: string) =>
  (cause: unknown): PdfToolsError =>
    PdfToolsError.fromUnknown({ reason, message, cause })

const invalidRequest = failureFor("InvalidRequest")

const ioFailure = failureFor("Io")

const parseFailure = failureFor("Parse")

const makeService = Effect.fn("PdfTools.make")(function* (
  config: PdfToolsConfig
): Effect.fn.Return<PdfToolsShape, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const run = Effect.fn("PdfTools.run")(function* (tool: ToolRun): Effect.fn.Return<string, PdfToolsError> {
    const command = Run.extendEnv(
      ChildProcess.make(tool.executable, tool.args, {
        forceKillAfter: `${config.forceKillAfterMillis} millis`,
        stdin: "ignore",
        stderr: "pipe",
        stdout: "pipe"
      }),
      { ...tool.env }
    )
    const output = yield* Run.collect(command, {
      timeout: `${config.timeoutMillis} millis`,
      maxOutputBytes: PER_STREAM_CAPTURE_CEILING_BYTES
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.mapError((error) =>
        toolFailure({ error, executable: tool.executable, what: tool.what, timeoutMillis: config.timeoutMillis })
      )
    )
    if (output.succeeded) return output.stdout
    return yield* PdfToolsError.make({
      reason: "ToolFailed",
      message: `${tool.executable} exited ${output.exitCode} while ${tool.what}.`,
      cause: O.some(Str.replace(EDGE_WHITESPACE, "")(output.stderr))
    })
  })

  const tempDir: Effect.Effect<string, PdfToolsError, Scope.Scope> = fs
    .makeTempDirectoryScoped({ prefix: "beep-pdf-tools-" })
    .pipe(Effect.mapError(ioFailure("Could not create a temp directory.")))

  const fontconfigEnv = Effect.fn("PdfTools.fontconfigEnv")(function* (pinned: {
    readonly request: SvgToPdfRequest
    readonly dir: string
  }): Effect.fn.Return<Readonly<Record<string, string>>, PdfToolsError> {
    if (O.isNone(pinned.request.fonts)) return {}
    const fonts = pinned.request.fonts.value
    const present = yield* fs.exists(fonts.directory).pipe(Effect.orElseSucceed(() => false))
    if (!present) {
      return yield* PdfToolsError.make({
        reason: "InvalidRequest",
        message: `The pinned font directory "${fonts.directory}" does not exist.`
      })
    }
    const file = path.join(pinned.dir, "fonts.conf")
    const document = yield* pinnedFontconfig(
      PinnedFontconfigRequest.make({ fonts, cacheDirectory: path.join(pinned.dir, "fontconfig-cache") })
    )
    yield* fs.writeFileString(file, document).pipe(Effect.mapError(ioFailure(`Could not write "${file}".`)))
    return { FONTCONFIG_FILE: file }
  })

  const svgToPdf: PdfToolsShape["svgToPdf"] = Effect.fn("PdfTools.svgToPdf")(function* (
    rawRequest
  ): Effect.fn.Return<SvgToPdfResult, PdfToolsError, Scope.Scope> {
    const request = yield* CheckedSvgToPdfRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError(invalidRequest("Invalid SVG to PDF request."))
    )
    const outputPath = path.resolve(request.outputPath)
    const dir = yield* tempDir
    const fontconfig = yield* fontconfigEnv({ request, dir })
    const pageCount = A.length(request.svgPaths)
    const converted = path.join(dir, "converted.pdf")
    yield* run({
      executable: config.rsvgConvertPath,
      args: [
        "--format",
        rsvgFormatOf(request),
        "--output",
        converted,
        ...A.map(request.svgPaths, (svgPath) => path.resolve(svgPath))
      ],
      env: { SOURCE_DATE_EPOCH: `${request.sourceDateEpoch}`, ...fontconfig },
      what: `converting SVG to PDF (pages: ${pageCount})`
    })
    const written = yield* fs.readFile(converted).pipe(Effect.mapError(ioFailure(`Could not read "${converted}".`)))
    const pdf = yield* stampHeader(request.pdfVersion)(written).pipe(
      Effect.fromOption(() =>
        PdfToolsError.make({ reason: "Parse", message: `${config.rsvgConvertPath} wrote no %PDF-1.x header.` })
      )
    )
    yield* fs.writeFile(outputPath, pdf).pipe(Effect.mapError(ioFailure(`Could not write "${outputPath}".`)))
    return SvgToPdfResult.make({ outputPath, pageCount, bytes: pdf.byteLength })
  }, Effect.scoped)

  const loadDocument = Effect.fn("PdfTools.loadDocument")(function* (
    pdfPath: string
  ): Effect.fn.Return<{ readonly bytes: Uint8Array; readonly doc: PDFDocument }, PdfToolsError> {
    const bytes = yield* fs.readFile(pdfPath).pipe(Effect.mapError(ioFailure(`Could not read "${pdfPath}".`)))
    const doc = yield* Effect.tryPromise({
      try: () => PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }),
      catch: parseFailure(`pdf-lib could not parse "${pdfPath}".`)
    })
    return { bytes, doc }
  })

  const inspect: PdfToolsShape["inspect"] = Effect.fn("PdfTools.inspect")(function* (pdfPath): Effect.fn.Return<
    PdfStructure,
    PdfToolsError
  > {
    const loaded = yield* loadDocument(pdfPath)
    const structure = yield* Effect.try({
      try: () => structureOf({ bytes: loaded.bytes, doc: loaded.doc, maxInflatedBytes: config.maxInflatedBytes }),
      catch: parseFailure(`Could not walk the structure of "${pdfPath}".`)
    })
    return yield* Effect.fromResult(structure)
  })

  const annotations: PdfToolsShape["annotations"] = Effect.fn("PdfTools.annotations")(
    function* (pdfPath): Effect.fn.Return<ReadonlyArray<PdfAnnotation>, PdfToolsError> {
      const { doc } = yield* loadDocument(pdfPath)
      return yield* Effect.try({
        try: () => annotationsOf(doc),
        catch: parseFailure(`Could not read the annotations of "${pdfPath}".`)
      })
    }
  )

  const rasterise = Effect.fn("PdfTools.rasterise")(function* (
    raster: Rasterise
  ): Effect.fn.Return<Uint8Array, PdfToolsError> {
    const page = `${raster.page}`
    yield* run({
      executable: config.pdftoppmPath,
      args: [
        "-r",
        `${raster.dpi}`,
        "-f",
        page,
        "-l",
        page,
        "-singlefile",
        ...(raster.antiAlias ? [] : ["-aa", "no", "-aaVector", "no"]),
        path.resolve(raster.pdfPath),
        raster.prefix
      ],
      env: {},
      what: `rasterising page ${page} at ${raster.dpi} dpi`
    })
    return yield* fs
      .readFile(`${raster.prefix}.ppm`)
      .pipe(Effect.mapError(ioFailure("Could not read the rendered PPM.")))
  })

  const measurePage: PdfToolsShape["measurePage"] = Effect.fn("PdfTools.measurePage")(function* (
    rawRequest
  ): Effect.fn.Return<RasterMetrics, PdfToolsError, Scope.Scope> {
    const request = yield* CheckedRasterRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError(invalidRequest("Invalid raster request."))
    )
    const dir = yield* tempDir
    const ppm = yield* rasterise({
      pdfPath: request.pdfPath,
      page: request.page,
      dpi: request.dpi,
      antiAlias: request.antiAlias,
      prefix: path.join(dir, "page")
    })
    return yield* Effect.fromResult(measureP6({ bytes: ppm, dpi: request.dpi, blackThreshold: request.blackThreshold }))
  }, Effect.scoped)

  const inkCoverage: PdfToolsShape["inkCoverage"] = Effect.fn("PdfTools.inkCoverage")(function* (
    rawRequest
  ): Effect.fn.Return<InkCoverage, PdfToolsError, Scope.Scope> {
    const request = yield* CheckedInkCoverageRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError(invalidRequest("Invalid ink-coverage request."))
    )
    const dir = yield* tempDir
    const base = yield* rasterise({
      pdfPath: request.base.pdfPath,
      page: request.base.page,
      dpi: request.dpi,
      antiAlias: false,
      prefix: path.join(dir, "base")
    })
    const marked = yield* rasterise({
      pdfPath: request.marked.pdfPath,
      page: request.marked.page,
      dpi: request.dpi,
      antiAlias: false,
      prefix: path.join(dir, "marked")
    })
    return yield* Effect.fromResult(
      inkCoverageOf({ base, marked, dilatePx: request.dilatePx, blackThreshold: COVERAGE_INK_MAX_LUMA })
    )
  }, Effect.scoped)

  const renderPng: PdfToolsShape["renderPng"] = Effect.fn("PdfTools.renderPng")(
    function* (rawRequest): Effect.fn.Return<string, PdfToolsError> {
      const request = yield* CheckedPngRequest.decodeUnknownEffect(rawRequest).pipe(
        Effect.mapError(invalidRequest("Invalid PNG request."))
      )
      const outputPath = path.resolve(request.outputPath)
      const prefix = Str.endsWith(".png")(outputPath) ? Str.slice(0, -".png".length)(outputPath) : outputPath
      const page = `${request.page}`
      yield* run({
        executable: config.pdftoppmPath,
        args: [
          "-png",
          "-r",
          `${request.dpi}`,
          "-f",
          page,
          "-l",
          page,
          "-singlefile",
          path.resolve(request.pdfPath),
          prefix
        ],
        env: {},
        what: `rendering page ${page} to PNG`
      })
      return `${prefix}.png`
    }
  )

  const pageText: PdfToolsShape["pageText"] = Effect.fn("PdfTools.pageText")(function* (rawRequest): Effect.fn.Return<
    string,
    PdfToolsError
  > {
    const request = yield* CheckedPageTextRequest.decodeUnknownEffect(rawRequest).pipe(
      Effect.mapError(invalidRequest("Invalid page-text request."))
    )
    const page = `${request.page}`
    return yield* run({
      executable: config.pdftotextPath,
      args: ["-f", page, "-l", page, "-enc", "UTF-8", path.resolve(request.pdfPath), "-"],
      env: {},
      what: `extracting the text of page ${page}`
    })
  })

  const pageWords: PdfToolsShape["pageWords"] = Effect.fn("PdfTools.pageWords")(
    function* (rawRequest): Effect.fn.Return<ReadonlyArray<TextBlock>, PdfToolsError> {
      const request = yield* CheckedPageTextRequest.decodeUnknownEffect(rawRequest).pipe(
        Effect.mapError(invalidRequest("Invalid page-words request."))
      )
      const page = `${request.page}`
      const xhtml = yield* run({
        executable: config.pdftotextPath,
        args: ["-bbox-layout", "-f", page, "-l", page, "-enc", "UTF-8", path.resolve(request.pdfPath), "-"],
        env: {},
        what: `extracting the text blocks of page ${page}`
      })
      return yield* parseBboxLayout(xhtml)
    }
  )

  return PdfTools.of({ annotations, inkCoverage, inspect, measurePage, pageText, pageWords, renderPng, svgToPdf })
})

/**
 * The PDF tools driver service: SVG to PDF, structure inspection, page rasters, page text and words, ink coverage
 * and annotations.
 *
 * **Example** (Build the layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { PdfTools } from "@beep/pdf-tools/PdfTools"
 *
 * Layer.isLayer(PdfTools.makeLayer()) // => true
 * ```
 *
 * @category services
 */
export class PdfTools extends Context.Service<PdfTools, PdfToolsShape>()($I.id("PdfTools")) {
  /**
   * Build the PDF tools service layer, with the default config when none is given.
   *
   * **Details**
   *
   * The layer never probes the executables; a missing tool surfaces as a `ToolUnavailable` `PdfToolsError` on first
   * use.
   *
   * **Example** (Build the layer with a short timeout)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PdfTools } from "@beep/pdf-tools/PdfTools"
   * import { PdfToolsConfig } from "@beep/pdf-tools/PdfToolsModels"
   *
   * Layer.isLayer(PdfTools.makeLayer(PdfToolsConfig.make({ timeoutMillis: 5_000 }))) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (
    ...config: ReadonlyArray<PdfToolsConfig>
  ): Layer.Layer<PdfTools, never, ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      PdfTools,
      makeService(A.isReadonlyArrayNonEmpty(config) ? A.headNonEmpty(config) : PdfToolsConfig.make({}))
    )
}
