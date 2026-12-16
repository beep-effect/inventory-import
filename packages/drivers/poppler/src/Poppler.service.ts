/**
 * Poppler-backed PDF page counting and page rasterization: `pdfinfo` reads the page count and `pdftoppm` renders one
 * page to a grayscale PNG in a scoped temporary folder, each call under the configured timeout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import { CommandFailureKind, Run } from "@beep/commands/Run"
import { ContentDigest } from "@beep/file-processing/Artifact/Artifact"
import { PageImage } from "@beep/file-processing/PageOcr/PageOcrSchema"

import { PopplerError } from "./Poppler.errors.ts"
import type { PopplerConfig, PopplerPage } from "./PopplerModels.schema.ts"

const forceKillAfterMillis = 5_000
const pagesPrefix = "Pages:"

/**
 * Rasterizer contract: count the pages of a PDF and render one page to a grayscale PNG.
 *
 * **Details**
 *
 * `probe` runs both tools once so a caller learns at start-up that one is missing. `pageCount` takes the path of a PDF
 * on disk; `renderPage` takes the file and the page, and answers the page image with the SHA-256 digest of its bytes.
 *
 * **Example** (Describe a rasterizer call)
 *
 * ```ts
 * import type { PopplerRasterizerShape } from "@beep/poppler/Poppler"
 * import { PopplerPage } from "@beep/poppler/PopplerModels"
 *
 * const firstPage = (rasterizer: PopplerRasterizerShape) =>
 *   rasterizer.renderPage(PopplerPage.make({ pageNumber: 1, pdfPath: "/tmp/synthetic.pdf" }))
 * typeof firstPage // => "function"
 * ```
 *
 * @category services
 */
export interface PopplerRasterizerShape {
  readonly pageCount: (pdfPath: string) => Effect.Effect<number, PopplerError>
  readonly probe: Effect.Effect<void, PopplerError>
  readonly renderPage: (page: PopplerPage) => Effect.Effect<PageImage, PopplerError>
}

/** The page count on `pdfinfo`'s `Pages:` line, none when the line is missing or holds no positive whole number. */
const pageCountOf = (stdout: string): O.Option<number> =>
  A.findFirst(Str.split(stdout, "\n"), Str.startsWith(pagesPrefix)).pipe(
    O.map((line) => A.filter(Str.split(Str.slice(Str.length(pagesPrefix))(line), /\s+/), Str.isNonEmpty)),
    O.flatMap((words) => (A.length(words) === 1 ? A.head(words) : O.none())),
    O.flatMap(Num.parse),
    O.filter((pages) => Number.isSafeInteger(pages) && pages > 0)
  )

/**
 * Create a rasterizer that shells out to `pdfinfo` and `pdftoppm`.
 *
 * **Details**
 *
 * `probe` runs `pdfinfo -v` and `pdftoppm -v` once so a caller learns at start-up, not per file, that a tool is
 * missing. `pageCount` reads the `Pages:` line of `pdfinfo`. `renderPage` renders one page with `pdftoppm -gray -png`
 * at the configured resolution into a scoped temporary directory and returns the bytes with their SHA-256 digest, so
 * two engines reading the same page can prove they saw the same image. Every call carries the configured timeout; a
 * tool that cannot be started is `EngineUnavailable`.
 *
 * **Example** (Describe the rasterizer's construction)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { makePopplerRasterizer } from "@beep/poppler/Poppler"
 * import { PopplerConfig } from "@beep/poppler/PopplerModels"
 *
 * Effect.isEffect(makePopplerRasterizer(PopplerConfig.make({}))) // => true
 * ```
 *
 * @category constructors
 */
export const makePopplerRasterizer = Effect.fn("Poppler.makeRasterizer")(function* (
  config: PopplerConfig
): Effect.fn.Return<
  PopplerRasterizerShape,
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const services = yield* Effect.context<ChildProcessSpawner.ChildProcessSpawner>()

  /** Runs one tool to its end and gives its standard output, failing on a start failure, a timeout or a bad status. */
  const run = Effect.fn("Poppler.run")(function* (call: {
    readonly tool: string
    readonly args: ReadonlyArray<string>
  }): Effect.fn.Return<string, PopplerError> {
    const command = ChildProcess.make(call.tool, call.args, {
      forceKillAfter: `${forceKillAfterMillis} millis`,
      stdin: "ignore"
    })
    const output = yield* Run.collect(command, { timeout: `${config.timeoutMillis} millis` }).pipe(
      Effect.provideContext(services),
      Effect.catchTags({
        CommandOutputError: () =>
          Effect.fail(
            PopplerError.make({ message: `${call.tool} printed more than it may.`, reason: "OutputInvalid" })
          ),
        CommandFailedError: (error) =>
          Effect.fail(
            CommandFailureKind.is.Timeout(error.kind)
              ? PopplerError.make({ message: `${call.tool} exceeded ${config.timeoutMillis} ms.`, reason: "TimedOut" })
              : PopplerError.make({ message: `${call.tool} could not be started.`, reason: "EngineUnavailable" })
          )
      })
    )
    if (output.exitCode !== 0) {
      return yield* PopplerError.make({
        message: `${call.tool} exited with status ${output.exitCode}.`,
        reason: "ProcessFailed"
      })
    }
    return output.stdout
  })

  const probe: PopplerRasterizerShape["probe"] = Effect.forEach(
    [config.pdfinfoPath, config.pdftoppmPath],
    (tool) => run({ tool, args: ["-v"] }),
    { concurrency: 1, discard: true }
  )

  const pageCount: PopplerRasterizerShape["pageCount"] = Effect.fn("Poppler.pageCount")(function* (
    pdfPath: string
  ): Effect.fn.Return<number, PopplerError> {
    const stdout = yield* run({ tool: config.pdfinfoPath, args: [pdfPath] })
    return yield* Effect.fromOption(pageCountOf(stdout)).pipe(
      Effect.mapError(() =>
        PopplerError.make({ message: "pdfinfo reported no usable page count.", reason: "OutputInvalid" })
      )
    )
  })

  /** Renders the page into a scoped temporary folder and reads the image back with its digest. */
  const renderInto = Effect.fn("Poppler.renderInto")(function* (
    page: PopplerPage
  ): Effect.fn.Return<PageImage, PopplerError | PlatformError.PlatformError, Scope.Scope> {
    const directory = yield* fs.makeTempDirectoryScoped({ prefix: "beep-poppler-" })
    const pageNumber = `${page.pageNumber}`
    yield* run({
      tool: config.pdftoppmPath,
      args: [
        "-r",
        `${config.dpi}`,
        "-gray",
        "-png",
        "-singlefile",
        "-f",
        pageNumber,
        "-l",
        pageNumber,
        page.pdfPath,
        path.join(directory, "page")
      ]
    })
    const bytes = yield* fs.readFile(path.join(directory, "page.png"))
    return PageImage.make({
      bytes,
      digest: ContentDigest.make(`sha256:${bytesToHex(sha256(bytes))}`),
      dpi: config.dpi,
      mediaType: "image/png"
    })
  })

  const renderPage: PopplerRasterizerShape["renderPage"] = Effect.fn("Poppler.renderPage")(
    function* (page: PopplerPage): Effect.fn.Return<PageImage, PopplerError | PlatformError.PlatformError> {
      return yield* Effect.scoped(renderInto(page))
    },
    Effect.catchTag("PlatformError", () =>
      Effect.fail(PopplerError.make({ message: "pdftoppm produced no page image.", reason: "OutputInvalid" }))
    )
  )

  return { pageCount, probe, renderPage }
})
