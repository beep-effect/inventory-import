/**
 * The pdf-lib walk that extracts the structural facts a filing validator needs: header version, page sizes, fonts and
 * their embedding, annotations, optional content, encryption, and the FlateDecode streams (object and cross-reference
 * streams included) a strict inflate rejects; and the annotation objects a reviewer left.
 *
 * @packageDocumentation
 */

import * as NodeBuffer from "node:buffer"
import * as NodeZlib from "node:zlib"

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { PDFDocument } from "pdf-lib"
import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObjectParser,
  PDFRawStream,
  PDFRef,
  PDFString
} from "pdf-lib"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { PdfToolsError } from "../PdfTools.errors.ts"
import type { StreamCheck } from "../PdfToolsModels.schema.ts"
import { PageSize, PdfAnnotation, PdfFont, PdfRect, PdfStructure, UndecodableStream } from "../PdfToolsModels.schema.ts"
import { $I } from "./identity.ts"

const oneCharPerByteDecoder = new TextDecoder("latin1")

/** The `%PDF-x.y` header's version, or nothing when the file opens with no header. */
const HEADER_VERSION = /^(?:%PDF-(\d\.\d))?[\s\S]*$/

const headerVersion = (bytes: Uint8Array): string =>
  Str.replace(HEADER_VERSION, "$1")(oneCharPerByteDecoder.decode(bytes.subarray(0, 16)))

const fontProgramKeys = A.map(["FontFile", "FontFile2", "FontFile3"], (key) => PDFName.of(key))

/** A value of a document with its indirect reference followed. */
const resolveIn =
  (doc: PDFDocument) =>
  (value: unknown): unknown =>
    value instanceof PDFRef ? doc.context.lookup(value) : value

/** A value of a document read as a dictionary, following a reference. */
const resolveDictIn =
  (doc: PDFDocument) =>
  (value: unknown): O.Option<PDFDict> => {
    const resolved = resolveIn(doc)(value)
    return resolved instanceof PDFDict ? O.some(resolved) : O.none()
  }

const MAX_FONT_GRAPH_NODES = 10_000
const MAX_FONT_GRAPH_DEPTH = 256

/** What a walk of a document's descendant-font graph remembers: settled fonts, the path it is on, and its budget. */
interface FontGraph {
  readonly doc: PDFDocument
  readonly settled: MutableHashMap.MutableHashMap<PDFDict, boolean>
  readonly visiting: MutableHashSet.MutableHashSet<PDFDict>
  readonly visited: MutableRef.MutableRef<number>
}

/** One font of the graph and how deep below a page's font it sits. */
interface FontVisit {
  readonly font: PDFDict
  readonly depth: number
}

const fontGraphFailure = (message: string): PdfToolsError => PdfToolsError.make({ reason: "Parse", message })

const enterFont =
  (graph: FontGraph) =>
  (visit: FontVisit): Result.Result<PDFDict, PdfToolsError> => {
    if (MutableHashSet.has(graph.visiting, visit.font)) {
      return Result.fail(fontGraphFailure("Cyclic PDF descendant-font graph."))
    }
    const visited = graph.visited.pipe(MutableRef.increment, MutableRef.get)
    return visit.depth > MAX_FONT_GRAPH_DEPTH || visited > MAX_FONT_GRAPH_NODES
      ? Result.fail(fontGraphFailure("PDF descendant-font graph exceeds inspection limits."))
      : Result.succeed(visit.font)
  }

const hasFontProgram =
  (graph: FontGraph) =>
  (font: PDFDict): boolean =>
    pipe(
      resolveDictIn(graph.doc)(font.get(PDFName.of("FontDescriptor"))),
      O.exists((descriptor) => A.some(fontProgramKeys, (key) => descriptor.has(key)))
    )

/** Whether any descendant of a composite font has its program embedded, stopping at the first one that has. */
const anyDescendantEmbedded =
  (graph: FontGraph) =>
  (descendants: {
    readonly entries: ReadonlyArray<unknown>
    readonly depth: number
  }): Result.Result<boolean, PdfToolsError> =>
    Result.gen(function* () {
      for (const entry of descendants.entries) {
        const descendant = resolveDictIn(graph.doc)(entry)
        if (O.isSome(descendant) && (yield* isEmbedded(graph)({ font: descendant.value, depth: descendants.depth }))) {
          return true
        }
      }
      return false
    })

/** Whether a font's program is embedded, through its descendant fonts for a composite font. */
const isEmbedded =
  (graph: FontGraph) =>
  (visit: FontVisit): Result.Result<boolean, PdfToolsError> => {
    const cached = MutableHashMap.get(graph.settled, visit.font)
    if (O.isSome(cached)) return Result.succeed(cached.value)
    return Result.gen(function* () {
      const font = yield* enterFont(graph)(visit)
      MutableHashSet.add(graph.visiting, font)
      const descendants = resolveIn(graph.doc)(font.get(PDFName.of("DescendantFonts")))
      const embedded =
        descendants instanceof PDFArray
          ? yield* anyDescendantEmbedded(graph)({ entries: descendants.asArray(), depth: visit.depth + 1 })
          : hasFontProgram(graph)(font)
      MutableHashSet.remove(graph.visiting, font)
      MutableHashMap.set(graph.settled, font, embedded)
      return embedded
    })
  }

const fontName = (font: PDFDict): string => {
  const base = font.get(PDFName.of("BaseFont"))
  return base instanceof PDFName ? base.decodeText() : ""
}

const fontOrder = Order.mapInput(Order.String, (font: PdfFont) => font.name)

const MAX_DEFLATE_EXPANSION_RATIO = 1032

const flateDecode = PDFName.of("FlateDecode")

const firstFilterIsFlate =
  (doc: PDFDocument) =>
  (dict: PDFDict): boolean => {
    const filter = resolveIn(doc)(dict.get(PDFName.of("Filter")))
    return (filter instanceof PDFArray ? resolveIn(doc)(filter.get(0)) : filter) === flateDecode
  }

const declaredLength =
  (doc: PDFDocument) =>
  (dict: PDFDict): O.Option<number> => {
    const length = resolveIn(doc)(dict.get(PDFName.of("Length")))
    return length instanceof PDFNumber && Number.isSafeInteger(length.asNumber()) && length.asNumber() >= 0
      ? O.some(length.asNumber())
      : O.none()
  }

const streamStart = />>\s*stream(?:\r\n|\n|\r)/
const endstreamNext = /^\s*endstream/

/** Whether two byte runs are equal, byte for byte. */
const sameBytes =
  (left: Uint8Array) =>
  (right: Uint8Array): boolean =>
    left.length === right.length && left.every((byte, index) => byte === right[index])

const matchIndex = (match: RegExpMatchArray): number => (P.isNumber(match.index) ? match.index : 0)

/** The bytes of a file, and its text one character a byte, read once and only when asked. */
interface PdfFile {
  readonly bytes: Uint8Array
  readonly text: () => string
}

const pdfFileOf = (bytes: Uint8Array): PdfFile => {
  const decoded = MutableRef.make<O.Option<string>>(O.none())
  const text = (): string => {
    const cached = MutableRef.get(decoded)
    if (O.isSome(cached)) return cached.value
    const fresh = oneCharPerByteDecoder.decode(bytes)
    MutableRef.set(decoded, O.some(fresh))
    return fresh
  }
  return { bytes, text }
}

/** Where the data of each definition of an object's stream starts in the file, the newest definition first. */
const dataOffsetsLastDefinitionFirst =
  (file: PdfFile) =>
  (ref: PDFRef): ReadonlyArray<number> =>
    pipe(
      A.fromIterable(
        Str.matchAll(new RegExp(`(?<!\\d)${ref.objectNumber}\\s+${ref.generationNumber}\\s+obj`, "g"))(file.text())
      ),
      A.flatMap((header) => {
        const pattern = new RegExp(streamStart.source, "g")
        pattern.lastIndex = matchIndex(header) + header[0].length
        return pipe(
          O.fromNullishOr(pattern.exec(file.text())),
          O.map((keyword) => keyword.index + keyword[0].length),
          A.fromOption
        )
      }),
      A.reverse
    )

/** A stream whose `/Length` pdf-lib did not read its bytes at. */
interface ShortenedStream {
  readonly file: PdfFile
  readonly ref: PDFRef
  readonly parsed: Uint8Array
  readonly length: number
}

const dataAtDeclaredLength = (stream: ShortenedStream): O.Option<Uint8Array> => {
  const { file, length, parsed } = stream
  const shared = Math.min(length, parsed.length)
  return A.findFirst(dataOffsetsLastDefinitionFirst(file)(stream.ref), (start) =>
    start + length <= file.bytes.length &&
    sameBytes(file.bytes.subarray(start, start + shared))(parsed.subarray(0, shared)) &&
    endstreamNext.test(Str.slice(start + length, start + length + 64)(file.text()))
      ? O.some(file.bytes.subarray(start, start + length))
      : O.none()
  )
}

/** One indirect stream object of a document, read from a file. */
interface StreamEntry {
  readonly doc: PDFDocument
  readonly file: PdfFile
  readonly ref: PDFRef
  readonly stream: PDFRawStream
}

/** A stream's raw bytes, re-read from the file when its declared, possibly indirect, length disagrees with the parse. */
const rawBytesOf = (entry: StreamEntry): Uint8Array => {
  const reread = pipe(
    declaredLength(entry.doc)(entry.stream.dict),
    O.filter((length) => length !== entry.stream.contents.length),
    O.flatMap((length) =>
      dataAtDeclaredLength({ file: entry.file, ref: entry.ref, parsed: entry.stream.contents, length })
    )
  )
  return O.isSome(reread) ? reread.value : entry.stream.contents
}

const containerTypes = A.map(["ObjStm", "XRef"], (type) => PDFName.of(type))
const containerMarkers = [/\/ObjStm/g, /\/XRef/g]
const boundedWidthObjectHeader = /(?<!\d)(\d{1,10})\s+(\d{1,5})\s+obj\b/g
const HEADER_SEARCH_BYTES_BEFORE_MARKER = 64 * 1024
const MAX_CONTAINER_CANDIDATES = 128

/** Where the container markers sit in a file, family by family, and whether the scan saw them all. */
interface MarkerScan {
  readonly offsets: ReadonlyArray<number>
  readonly check: StreamCheck
}

const markerOffsets = (file: PdfFile): MarkerScan => {
  const offsets: Array<number> = []
  for (const marker of containerMarkers) {
    for (const found of Str.matchAll(marker)(file.text())) {
      if (offsets.length === MAX_CONTAINER_CANDIDATES) return { offsets, check: "LimitReached" }
      offsets.push(matchIndex(found))
    }
  }
  return { offsets, check: "Complete" }
}

/** The last object header within a bounded window before a marker, with where that object's body starts. */
const lastObjHeaderBefore =
  (bytes: Uint8Array) =>
  (at: number): O.Option<readonly [PDFRef, number]> => {
    const from = Math.max(0, at - HEADER_SEARCH_BYTES_BEFORE_MARKER)
    const headers = A.fromIterable(
      Str.matchAll(boundedWidthObjectHeader)(oneCharPerByteDecoder.decode(bytes.subarray(from, at)))
    )
    return O.map(A.last(headers), (header): readonly [PDFRef, number] => [
      PDFRef.of(Number(header[1]), Number(header[2])),
      from + matchIndex(header) + header[0].length
    ])
  }

/** The object or cross-reference stream an object body parses to, if it is one. */
const containerStreamAt =
  (doc: PDFDocument) =>
  (bytes: Uint8Array) =>
  ([ref, body]: readonly [PDFRef, number]): ReadonlyArray<readonly [PDFRef, PDFRawStream]> =>
    pipe(
      Result.try(() => PDFObjectParser.forBytes(bytes.subarray(body), doc.context).parseObject()),
      Result.getSuccess,
      O.filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream &&
          A.contains(containerTypes, resolveIn(doc)(object.dict.get(PDFName.of("Type"))))
      ),
      O.map((stream) => [ref, stream] as const),
      A.fromOption
    )

/** The object and cross-reference streams found by scanning the file, and whether the scan finished. */
interface ContainerScan {
  readonly streams: ReadonlyArray<readonly [PDFRef, PDFRawStream]>
  readonly check: StreamCheck
}

/** The object and cross-reference streams of a file, found by a bounded scan for their markers. */
const containerStreamsOf =
  (doc: PDFDocument) =>
  (file: PdfFile): ContainerScan => {
    const { bytes } = file
    const discovery = markerOffsets(file)
    const streams = pipe(
      discovery.offsets,
      A.flatMap((at) => A.fromOption(lastObjHeaderBefore(bytes)(at))),
      A.dedupeWith(([, a], [, b]) => a === b),
      A.flatMap(containerStreamAt(doc)(bytes))
    )
    return { streams, check: discovery.check }
  }

const objectOrder = Order.mapInput(Order.Number, ([ref]: readonly [PDFRef, PDFRawStream]) => ref.objectNumber)

const isOutputLimit = (cause: unknown): boolean => P.hasProperty(cause, "code") && cause.code === "ERR_BUFFER_TOO_LARGE"

/** What the strict-inflate check may still inflate, and whether it ran out. */
interface InflateBudget {
  readonly remaining: MutableRef.MutableRef<number>
  readonly exhausted: MutableRef.MutableRef<boolean>
}

const RUNTIME_MAX_INFLATE_OUTPUT_BYTES = NodeBuffer.constants.MAX_LENGTH

const exhaust = (budget: InflateBudget): O.Option<string> => {
  MutableRef.set(budget.remaining, 0)
  MutableRef.set(budget.exhausted, true)
  return O.none()
}

const failureReason = (cause: unknown): string =>
  P.isError(cause) && Str.isNonEmpty(cause.message) ? cause.message : "inflate failed"

/** A stream's raw bytes inflated strictly against the budget: none when they inflate, else zlib's reason. */
const inflateFailure =
  (budget: InflateBudget) =>
  (raw: Uint8Array): O.Option<string> => {
    const remaining = MutableRef.get(budget.remaining)
    if (remaining < 1) {
      MutableRef.set(budget.exhausted, true)
      return O.none()
    }
    return Result.match(
      Result.try(() =>
        NodeZlib.inflateSync(raw, { maxOutputLength: Math.min(remaining, RUNTIME_MAX_INFLATE_OUTPUT_BYTES) })
      ),
      {
        onSuccess: (inflated) => {
          MutableRef.set(budget.remaining, remaining - inflated.length)
          return O.none()
        },
        onFailure: (cause) => {
          if (isOutputLimit(cause)) return exhaust(budget)
          MutableRef.set(budget.remaining, remaining - Math.min(remaining, raw.length * MAX_DEFLATE_EXPANSION_RATIO))
          return O.some(failureReason(cause))
        }
      }
    )
  }

/**
 * A loaded document, its bytes, and how much its stream check may inflate.
 *
 * @category models
 */
export interface StructureInput {
  readonly bytes: Uint8Array
  readonly doc: PDFDocument
  readonly maxInflatedBytes: number
}

/** The undecodable streams of a file and how far the check and the container scan got. */
interface StreamReport {
  readonly streams: ReadonlyArray<UndecodableStream>
  readonly check: StreamCheck
  readonly discovery: StreamCheck
}

const isRawStreamEntry = (entry: readonly [PDFRef, unknown]): entry is [PDFRef, PDFRawStream] =>
  entry[1] instanceof PDFRawStream

const undecodableStreamsOf = (input: StructureInput): StreamReport => {
  const { bytes, doc } = input
  if (doc.isEncrypted) return { streams: [], check: "Encrypted", discovery: "Encrypted" }
  const file = pdfFileOf(bytes)
  const budget: InflateBudget = {
    remaining: MutableRef.make(input.maxInflatedBytes),
    exhausted: MutableRef.make(false)
  }
  const containers = containerStreamsOf(doc)(file)
  const streams = pipe(
    A.filter(doc.context.enumerateIndirectObjects(), isRawStreamEntry),
    A.appendAll(containers.streams),
    A.filter(([, stream]) => firstFilterIsFlate(doc)(stream.dict)),
    A.sort(objectOrder),
    A.flatMap(([ref, stream]) =>
      MutableRef.get(budget.exhausted)
        ? []
        : pipe(
            inflateFailure(budget)(rawBytesOf({ doc, file, ref, stream })),
            O.map((reason) =>
              UndecodableStream.make({ objectNumber: ref.objectNumber, generation: ref.generationNumber, reason })
            ),
            A.fromOption
          )
    )
  )
  return {
    streams,
    check: MutableRef.get(budget.exhausted) ? "LimitReached" : "Complete",
    discovery: containers.check
  }
}

const annotationCountOf = (doc: PDFDocument): number =>
  A.reduce(doc.getPages(), 0, (total, page) =>
    O.match(O.fromUndefinedOr(page.node.Annots()), {
      onNone: () => total,
      onSome: (annots) => total + annots.size()
    })
  )

/** The font dictionaries of a page's resources, each with its key: its reference, or its name when inline. */
const pageFontsOf =
  (doc: PDFDocument) =>
  (page: ReturnType<PDFDocument["getPages"]>[number]): ReadonlyArray<readonly [string, PDFDict]> =>
    pipe(
      O.fromUndefinedOr(page.node.Resources()),
      O.flatMap((resources) => resolveDictIn(doc)(resources.get(PDFName.of("Font")))),
      O.match({ onNone: () => [], onSome: (fontDict) => fontDict.entries() }),
      A.flatMap(([, value]) =>
        pipe(
          resolveDictIn(doc)(value),
          O.map((font) => [value instanceof PDFRef ? value.toString() : fontName(font), font] as const),
          A.fromOption
        )
      )
    )

/** Every distinct font the pages reference, with whether its program is embedded, in name order. */
const fontsOf = (doc: PDFDocument): Result.Result<ReadonlyArray<PdfFont>, PdfToolsError> =>
  Result.gen(function* () {
    const fonts = MutableHashMap.empty<string, PdfFont>()
    const graph: FontGraph = {
      doc,
      settled: MutableHashMap.empty(),
      visiting: MutableHashSet.empty(),
      visited: MutableRef.make(0)
    }
    for (const [key, font] of A.flatMap(doc.getPages(), pageFontsOf(doc))) {
      const embedded = yield* isEmbedded(graph)({ font, depth: 0 })
      MutableHashMap.set(fonts, key, PdfFont.make({ name: fontName(font), embedded }))
    }
    return pipe(fonts, MutableHashMap.values, A.fromIterable, A.sort(fontOrder))
  })

/**
 * Extract the structure of a loaded document. `maxInflatedBytes` caps what the undecodable-stream check may inflate;
 * reaching it ends that check early (`streamCheck: "LimitReached"`) and never fails the inspection.
 * `containerDiscovery` independently reports whether raw container discovery completed; both must be `Complete` for
 * an exhaustive stream check.
 *
 * @category getters
 */
export const structureOf = (input: StructureInput): Result.Result<PdfStructure, PdfToolsError> =>
  Result.gen(function* () {
    const { bytes, doc } = input
    const fonts = yield* fontsOf(doc)
    const pages = A.map(doc.getPages(), (page) => {
      const { width, height } = page.getSize()
      return PageSize.make({ widthPt: width, heightPt: height })
    })
    const { streams, check, discovery } = undecodableStreamsOf(input)
    return PdfStructure.make({
      headerVersion: headerVersion(bytes),
      pages,
      fonts,
      annotationCount: annotationCountOf(doc),
      hasOptionalContent: doc.catalog.has(PDFName.of("OCProperties")),
      encrypted: doc.isEncrypted,
      undecodableStreams: streams,
      streamCheck: check,
      containerDiscovery: discovery
    })
  })

const textIn =
  (doc: PDFDocument) =>
  (value: unknown): O.Option<string> => {
    const resolved = resolveIn(doc)(value)
    return resolved instanceof PDFString || resolved instanceof PDFHexString ? O.some(resolved.decodeText()) : O.none()
  }

const numbersIn =
  (doc: PDFDocument) =>
  (value: unknown): ReadonlyArray<number> => {
    const resolved = resolveIn(doc)(value)
    return resolved instanceof PDFArray
      ? A.map(resolved.asArray(), (entry) => (entry instanceof PDFNumber ? entry.asNumber() : Number.NaN))
      : []
  }

/** A `/Rect` as four finite numbers: two opposite corners, bottom-left up. */
const RectCorners = S.Tuple([S.Finite, S.Finite, S.Finite, S.Finite]).pipe(
  $I.annotate("RectCorners", { description: "A `/Rect` as four finite numbers: two opposite corners." }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A page's crop box: its origin and height in points. */
interface CropBox {
  readonly x: number
  readonly y: number
  readonly height: number
}

/** A `/Rect` turned into points from the crop box's top-left corner, if it holds four finite numbers. */
const rectFromCropBoxTopLeft =
  (box: CropBox) =>
  (numbers: ReadonlyArray<number>): O.Option<PdfRect> =>
    O.flatMap(RectCorners.decodeUnknownOption(numbers), ([x1, y1, x2, y2]) => {
      const top = box.y + box.height
      return PdfRect.makeOption({
        xMin: Math.min(x1, x2) - box.x,
        yMin: top - Math.max(y1, y2),
        xMax: Math.max(x1, x2) - box.x,
        yMax: top - Math.min(y1, y2)
      })
    })

/** One annotation dictionary of a page, read as an annotation if it has a readable `/Rect`. */
const annotationOf =
  (on: { readonly doc: PDFDocument; readonly page: number; readonly box: CropBox }) =>
  (dict: PDFDict): O.Option<PdfAnnotation> =>
    O.map(rectFromCropBoxTopLeft(on.box)(numbersIn(on.doc)(dict.get(PDFName.of("Rect")))), (rect) => {
      const subtype = dict.get(PDFName.of("Subtype"))
      return PdfAnnotation.make({
        page: on.page,
        subtype: subtype instanceof PDFName ? subtype.decodeText() : "",
        rect,
        contents: textIn(on.doc)(dict.get(PDFName.of("Contents"))),
        author: textIn(on.doc)(dict.get(PDFName.of("T")))
      })
    })

/**
 * Every annotation object on every page, in page order; entries without a readable `/Rect` are skipped.
 *
 * @category getters
 */
export const annotationsOf = (doc: PDFDocument): ReadonlyArray<PdfAnnotation> =>
  A.flatMap(doc.getPages(), (page, index) =>
    pipe(
      O.fromUndefinedOr(page.node.Annots()),
      O.match({ onNone: () => [], onSome: (annots) => annots.asArray() }),
      A.map((entry) =>
        O.flatMap(resolveDictIn(doc)(entry), annotationOf({ doc, page: index + 1, box: page.getCropBox() }))
      ),
      A.getSomes
    )
  )
