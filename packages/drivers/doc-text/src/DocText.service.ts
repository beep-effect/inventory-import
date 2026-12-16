/**
 * The JavaScript document text engine of the file-processing capability: text from a PDF's text layer with unpdf,
 * and from a DOCX with mammoth, with no external runtime.
 *
 * **Details**
 *
 * A DOCX reaches mammoth only after this module has checked it: the archive is read as a stream within entry, size,
 * XML node and depth limits, only the parts mammoth reads are kept, and mammoth receives a new archive holding just
 * those parts. A crafted archive therefore cannot make mammoth inflate or parse more than the limits allow.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { UnzipFile } from "fflate"
import { Unzip, UnzipInflate, zipSync } from "fflate"
import mammoth from "mammoth"
import { SaxesParser } from "saxes"
import { extractText, getDocumentProxy } from "unpdf"

import { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import { FileProcessingOperationError } from "@beep/file-processing/Operation/Operation"
import type { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { DetectionResult } from "@beep/file-processing/Operation/OperationSchema"
import type { FileProcessingEngineShape } from "@beep/file-processing/Service/FileProcessingService"
import {
  FileFormatFamily,
  FileProcessingEngineDescriptor,
  classifyFormatFromExtension
} from "@beep/file-processing/Strategy/Strategy"
import { getSomesStruct } from "@beep/utils/Option"

import type { DocTextError } from "./DocText.errors.ts"
import { DocTextErrorOptions, DocTextErrorReason, makeDocTextError } from "./DocText.errors.ts"

/**
 * Engine version reported by the document text engine.
 *
 * **Example** (Read the engine version)
 *
 * ```ts
 * import { DOC_TEXT_ENGINE_VERSION } from "@beep/doc-text/DocText"
 *
 * DOC_TEXT_ENGINE_VERSION // => "1"
 * ```
 *
 * @category constants
 */
export const DOC_TEXT_ENGINE_VERSION = "1"

/**
 * Descriptor of the document text engine: it detects formats and extracts the text of PDF text layers and DOCX
 * files.
 *
 * **Example** (Read the descriptor)
 *
 * ```ts
 * import { DocTextFileProcessingEngineDescriptor } from "@beep/doc-text/DocText"
 *
 * DocTextFileProcessingEngineDescriptor.name // => "doc-text-js"
 * DocTextFileProcessingEngineDescriptor.supportedFormats // => ["PdfTextLayer", "Docx"]
 * ```
 *
 * @category constants
 */
export const DocTextFileProcessingEngineDescriptor = FileProcessingEngineDescriptor.make({
  capabilities: ["Detect", "ExtractText"],
  engine: "Tika",
  name: "doc-text-js",
  supportedFormats: ["PdfTextLayer", "Docx"],
  version: DOC_TEXT_ENGINE_VERSION
})

const noContext = DocTextErrorOptions.make({})

const failWith = (reason: DocTextErrorReason): DocTextError => makeDocTextError(reason, noContext)

const operationFailure =
  (operation: ExtractFileOperation) =>
  (error: DocTextError): FileProcessingOperationError => {
    const context = {
      artifactId: operation.source.id,
      engine: DocTextFileProcessingEngineDescriptor.name,
      format: operation.format,
      operationId: operation.operationId
    }
    return DocTextErrorReason.match(error.reason, {
      EmptyTextLayer: () =>
        FileProcessingOperationError.fromReason("FileExtractionFailed", {
          ...context,
          details: { outcome: "empty-text-layer", ocr: "disabled" },
          message: "The PDF has no extractable text layer and OCR is disabled."
        }),
      Extraction: () =>
        FileProcessingOperationError.fromReason("FileExtractionFailed", {
          ...context,
          message: "Document text extraction failed inside the driver boundary."
        }),
      InputLimit: () =>
        FileProcessingOperationError.fromReason("OutputLimitExceeded", {
          ...context,
          message: "Document source or expanded contents exceed the extraction resource limits."
        }),
      SourceBytesUnavailable: () =>
        FileProcessingOperationError.fromReason("FileExtractionFailed", {
          ...context,
          message: "Document extraction requires in-memory source bytes."
        })
    })
  }

const sourceBytes = (operation: ExtractFileOperation): Effect.Effect<Uint8Array, DocTextError> =>
  O.match(O.fromUndefinedOr(operation.source.bytes), {
    onNone: () => Effect.fail(failWith("SourceBytesUnavailable")),
    onSome: (bytes) =>
      O.exists(O.fromUndefinedOr(operation.maxMaterializedBytes), (limit) => bytes.byteLength > limit)
        ? Effect.fail(failWith("InputLimit"))
        : Effect.succeed(bytes)
  })

const extractionFailed = (): DocTextError => failWith("Extraction")

const isBlank = (text: string): boolean => O.isNone(Str.match(/\S/u)(text))

const extractPdf = Effect.fn("DocTextFileProcessingEngine.extractPdf")(function* (
  operation: ExtractFileOperation
): Effect.fn.Return<ExtractionResult, DocTextError> {
  const bytes = yield* sourceBytes(operation)
  // pdf.js detaches the buffer it is given, so it gets a copy and the caller's bytes stay readable.
  const bytesForPdfjsToDetach = new Uint8Array(bytes)
  const proxy = yield* Effect.tryPromise({
    try: () => getDocumentProxy(bytesForPdfjsToDetach, { verbosity: 0 }),
    catch: extractionFailed
  })
  const result = yield* Effect.tryPromise({
    try: () => extractText(proxy, { mergePages: true }),
    catch: extractionFailed
  })

  if (isBlank(result.text)) {
    return yield* failWith("EmptyTextLayer")
  }

  return ExtractionResult.make({
    engine: DocTextFileProcessingEngineDescriptor.name,
    engineVersion: DOC_TEXT_ENGINE_VERSION,
    format: operation.format,
    metadata: { "pdf.totalPages": `${result.totalPages}` },
    operationId: operation.operationId,
    sourceArtifactId: operation.source.id,
    text: result.text,
    warnings: []
  })
})

const DOCX_MAX_SOURCE_BYTES = 20 * 1024 * 1024
const DOCX_MAX_EXPANDED_BYTES = 8 * 1024 * 1024
const DOCX_MAX_ENTRIES = 512
const DOCX_MAX_XML_NODES = 1_000_000
const DOCX_MAX_XML_DEPTH = 128
const DOCX_COMPRESSED_CHUNK_BYTES = 1_024
const DOCX_XML_BYTES_PER_NODE = 8

const PACKAGE_RELATIONSHIPS_NAMESPACE = "http://schemas.openxmlformats.org/package/2006/relationships"
const OFFICE_RELATIONSHIP_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"
const relationshipTypes = A.map(
  ["officeDocument", "comments", "endnotes", "footnotes", "numbering", "styles"],
  (part) => `${OFFICE_RELATIONSHIP_TYPE}${part}`
)
const relatedParts = ["comments", "endnotes", "footnotes", "numbering", "styles"]
const partsWithOwnRelationships = ["comments", "endnotes", "footnotes"]

const utf8 = new TextDecoder("utf-8", { fatal: true })

/** The UTF-8 text of an XML part without leading byte-order marks; none when the bytes are not valid UTF-8. */
const decodeXmlText = O.liftThrowable((content: Uint8Array): string => Str.replace(/^﻿+/u, "")(utf8.decode(content)))

/** The running state of one bounded DOCX read: what it has admitted and counted, and the first limit it broke. */
interface DocxScan {
  readonly maxBytes: number
  readonly maxNodes: number
  readonly members: MutableHashMap.MutableHashMap<string, UnzipFile>
  readonly names: MutableHashSet.MutableHashSet<string>
  readonly relationships: MutableHashMap.MutableHashMap<string, R.ReadonlyRecord<string, string>>
  readonly entries: MutableRef.MutableRef<number>
  readonly expanded: MutableRef.MutableRef<number>
  readonly failure: MutableRef.MutableRef<O.Option<DocTextErrorReason>>
  readonly nodes: MutableRef.MutableRef<number>
  readonly parts: MutableRef.MutableRef<ReadonlyArray<readonly [string, Uint8Array]>>
}

const failed = (scan: DocxScan): boolean => scan.failure.pipe(MutableRef.get, O.isSome)

/** Record the first limit the read broke; later ones are ignored, so the reported reason is the first. */
const refuse =
  (scan: DocxScan) =>
  (reason: DocTextErrorReason): void => {
    if (!failed(scan)) {
      MutableRef.set(scan.failure, O.some(reason))
    }
  }

const chargeNode = (scan: DocxScan): void => {
  if (MutableRef.incrementAndGet(scan.nodes) > scan.maxNodes) {
    refuse(scan)("InputLimit")
  }
}

const unsafeEntryName = (name: string): boolean =>
  Str.startsWith("/")(name) ||
  Str.includes("\\")(name) ||
  Str.includes("//")(name) ||
  A.some(Str.split("/")(name), (part) => part === "." || part === "..")

const admitEntry =
  (scan: DocxScan) =>
  (file: UnzipFile): void => {
    if (failed(scan)) {
      return
    }
    if (MutableRef.incrementAndGet(scan.entries) > DOCX_MAX_ENTRIES) {
      return refuse(scan)("InputLimit")
    }
    if (MutableHashSet.has(scan.names, file.name) || unsafeEntryName(file.name)) {
      return refuse(scan)("Extraction")
    }
    MutableHashSet.add(scan.names, file.name)
    MutableHashMap.set(scan.members, file.name, file)
  }

const feedArchive =
  (scan: DocxScan) =>
  (bytes: Uint8Array): void => {
    const unzip = new Unzip(admitEntry(scan))
    unzip.register(UnzipInflate)
    const offsets = A.filter(
      A.makeBy(
        Math.ceil(bytes.byteLength / DOCX_COMPRESSED_CHUNK_BYTES),
        (index) => index * DOCX_COMPRESSED_CHUNK_BYTES
      ),
      (offset) => offset < bytes.byteLength
    )
    A.forEach(offsets, (offset) => {
      if (!failed(scan)) {
        const end = offset + DOCX_COMPRESSED_CHUNK_BYTES
        unzip.push(bytes.subarray(offset, end), end >= bytes.byteLength)
      }
    })
  }

const concatChunks = (chunks: ReadonlyArray<Uint8Array>): Uint8Array => {
  const joined = new Uint8Array(A.reduce(chunks, 0, (size, chunk) => size + chunk.byteLength))
  A.reduce(chunks, 0, (offset, chunk) => {
    joined.set(chunk, offset)
    return offset + chunk.byteLength
  })
  return joined
}

const exceedsRemainingBudget =
  (scan: DocxScan) =>
  (file: UnzipFile): boolean =>
    O.exists(O.fromUndefinedOr(file.originalSize), (size) => size > scan.maxBytes - MutableRef.get(scan.expanded))

/** Inflate one archive member within the expanded-bytes budget; none when it broke a limit or did not finish. */
const inflateMember =
  (scan: DocxScan) =>
  (file: UnzipFile): O.Option<Uint8Array> => {
    if (exceedsRemainingBudget(scan)(file)) {
      refuse(scan)("InputLimit")
      return O.none()
    }
    let chunks: ReadonlyArray<Uint8Array> = []
    let complete = false
    file.ondata = (error, data, final) => {
      if (P.isNotNull(error)) {
        return refuse(scan)("Extraction")
      }
      if (MutableRef.updateAndGet(scan.expanded, (expanded) => expanded + data.byteLength) > scan.maxBytes) {
        return refuse(scan)("InputLimit")
      }
      chunks = A.append(chunks, data)
      complete = final
    }
    file.start()
    if (!complete) {
      refuse(scan)("Extraction")
    }
    return failed(scan) ? O.none() : O.some(concatChunks(chunks))
  }

/** The namespace prefixes an element's attributes declare, the default namespace under the empty prefix. */
const namespaceScope = (
  attributes: R.ReadonlyRecord<string, string>
): MutableHashMap.MutableHashMap<string, string> => {
  const scope = MutableHashMap.empty<string, string>()
  A.forEach(R.toEntries(attributes), ([attribute, uri]) => {
    if (attribute === "xmlns") {
      MutableHashMap.set(scope, "", uri)
    } else if (Str.startsWith("xmlns:")(attribute)) {
      MutableHashMap.set(scope, Str.slice(6)(attribute), uri)
    }
  })
  return scope
}

const splitQualifiedName = (name: string): readonly [string, string] =>
  O.match(Str.indexOf(":")(name), {
    onNone: () => ["", name] as const,
    onSome: (separator) => [Str.slice(0, separator)(name), Str.slice(separator + 1)(name)] as const
  })

/** Whether an element is a package `Relationship`, its prefix resolved through the innermost scope declaring it. */
const isRelationshipElement =
  (scopes: ReadonlyArray<MutableHashMap.MutableHashMap<string, string>>) =>
  (name: string): boolean => {
    const [prefix, local] = splitQualifiedName(name)
    const uri = A.findFirst(A.reverse(scopes), (scope) => MutableHashMap.get(scope, prefix))
    return local === "Relationship" && O.contains(uri, PACKAGE_RELATIONSHIPS_NAMESPACE)
  }

/** A relationship target as Mammoth resolves it: absolute from the package root, else beside the source part. */
const joinPathLikeMammoth = (link: { readonly source: string; readonly target: string }): string => {
  const base = Str.replace(/(?:^|\/)_rels\/[^/]*$/u, "")(link.source)
  if (Str.startsWith("/")(link.target)) {
    return Str.slice(1)(link.target)
  }
  return Str.isEmpty(base) ? link.target : `${base}/${link.target}`
}

/**
 * Parse one XML part within the node and depth limits, and read the first existing target of each relationship type
 * Mammoth follows from its top-level package relationships.
 */
const scanRelationships =
  (scan: DocxScan) =>
  (part: { readonly name: string; readonly text: string }): R.ReadonlyRecord<string, string> => {
    let targets: R.ReadonlyRecord<string, string> = R.empty()
    let depth = 0
    let scopes: ReadonlyArray<MutableHashMap.MutableHashMap<string, string>> = []
    const remember = (relationship: { readonly target: string; readonly type: string }): void => {
      if (!A.contains(relationshipTypes, relationship.type) || R.has(targets, relationship.type)) {
        return
      }
      const resolved = joinPathLikeMammoth({ source: part.name, target: relationship.target })
      if (MutableHashSet.has(scan.names, resolved)) {
        targets = R.set(targets, relationship.type, resolved)
      }
    }
    const charge = (): void => chargeNode(scan)
    const parser = new SaxesParser({ xmlns: false })
    parser.on("error", () => refuse(scan)("Extraction"))
    parser.on("doctype", () => refuse(scan)("InputLimit"))
    parser.on("opentag", (tag) => {
      charge()
      depth = depth + 1
      if (depth > DOCX_MAX_XML_DEPTH) {
        refuse(scan)("InputLimit")
      }
      scopes = A.append(scopes, namespaceScope(tag.attributes))
      const relationship = O.all({ target: R.get(tag.attributes, "Target"), type: R.get(tag.attributes, "Type") })
      if (depth === 2 && O.isSome(relationship) && isRelationshipElement(scopes)(tag.name)) {
        remember(relationship.value)
      }
    })
    parser.on("closetag", () => {
      depth = depth - 1
      scopes = A.dropRight(scopes, 1)
    })
    parser.on("attribute", charge)
    parser.on("text", charge)
    parser.on("cdata", charge)
    parser.on("comment", charge)
    parser.on("processinginstruction", charge)
    parser.write(part.text).close()
    return targets
  }

const loadPart =
  (scan: DocxScan) =>
  (part: { readonly file: UnzipFile; readonly name: string }): R.ReadonlyRecord<string, string> => {
    const content = inflateMember(scan)(part.file)
    if (O.isNone(content)) {
      return R.empty()
    }
    MutableRef.update(scan.parts, A.append([part.name, content.value] as const))
    const text = decodeXmlText(content.value)
    if (O.isNone(text)) {
      refuse(scan)("Extraction")
      return R.empty()
    }
    const targets = scanRelationships(scan)({ name: part.name, text: text.value })
    MutableHashMap.set(scan.relationships, part.name, targets)
    return targets
  }

/** Read one part once, keeping its bytes for the repacked archive; a missing part reads as no relationships. */
const readPart =
  (scan: DocxScan) =>
  (name: string): R.ReadonlyRecord<string, string> => {
    const cached = MutableHashMap.get(scan.relationships, name)
    if (O.isSome(cached)) {
      return cached.value
    }
    const member = MutableHashMap.get(scan.members, name)
    if (failed(scan) || O.isNone(member)) {
      return R.empty()
    }
    return loadPart(scan)({ file: member.value, name })
  }

/** The part a relationship type points to from a relationships part, else the path Mammoth falls back to. */
const selectPart =
  (scan: DocxScan) =>
  (selection: { readonly fallback: string; readonly name: string; readonly type: string }): string =>
    R.get(readPart(scan)(selection.name), `${OFFICE_RELATIONSHIP_TYPE}${selection.type}`).pipe(
      A.fromOption,
      A.append(selection.fallback),
      A.headNonEmpty
    )

const relationshipsPartOf = (name: string): string => Str.replace(/(^|\/)([^/]*)$/u, "$1_rels/$2.rels")(name)

/** Read the parts Mammoth reads, in the order it reads them, the main document last. */
const collectMammothParts = (scan: DocxScan): void => {
  readPart(scan)("[Content_Types].xml")
  const main = selectPart(scan)({ fallback: "word/document.xml", name: "_rels/.rels", type: "officeDocument" })
  const mainRelationships = relationshipsPartOf(main)
  A.forEach(relatedParts, (type) => {
    const part = selectPart(scan)({ fallback: `word/${type}.xml`, name: mainRelationships, type })
    if (A.contains(partsWithOwnRelationships, type)) {
      readPart(scan)(relationshipsPartOf(part))
    }
    readPart(scan)(part)
  })
  readPart(scan)(main)
}

const scanDocx = (input: {
  readonly bytes: Uint8Array
  readonly maxBytes: number
}): Result.Result<Uint8Array, DocTextErrorReason> => {
  if (input.bytes.byteLength > DOCX_MAX_SOURCE_BYTES) {
    return Result.fail("InputLimit")
  }
  const scan: DocxScan = {
    entries: MutableRef.make(0),
    expanded: MutableRef.make(0),
    failure: MutableRef.make(O.none<DocTextErrorReason>()),
    maxBytes: input.maxBytes,
    maxNodes: Num.clamp(Math.floor(input.maxBytes / DOCX_XML_BYTES_PER_NODE), {
      maximum: DOCX_MAX_XML_NODES,
      minimum: 1
    }),
    members: MutableHashMap.empty(),
    names: MutableHashSet.empty(),
    nodes: MutableRef.make(0),
    parts: MutableRef.make<ReadonlyArray<readonly [string, Uint8Array]>>([]),
    relationships: MutableHashMap.empty()
  }
  feedArchive(scan)(input.bytes)
  if (MutableRef.get(scan.entries) === 0) {
    refuse(scan)("Extraction")
  }
  collectMammothParts(scan)
  return scan.failure.pipe(
    MutableRef.get,
    O.match({
      onNone: () => Result.succeed(zipSync(scan.parts.pipe(MutableRef.get, R.fromEntries), { level: 0 })),
      onSome: (reason) => Result.fail(reason)
    })
  )
}

/**
 * Check a DOCX against the limits and repack the parts Mammoth reads into a new, uncompressed archive.
 *
 * A library throw (an unknown compression method, a corrupt stream) is an extraction failure; a broken limit keeps
 * its own reason.
 */
const boundedDocx = (input: {
  readonly bytes: Uint8Array
  readonly maxBytes: number
}): Effect.Effect<Uint8Array, DocTextError> =>
  Effect.try({ try: () => scanDocx(input), catch: (): DocTextErrorReason => "Extraction" }).pipe(
    Effect.flatMap(Effect.fromResult),
    Effect.mapError(failWith)
  )

const docxExpandedBudget = (operation: ExtractFileOperation): number =>
  O.match(O.fromUndefinedOr(operation.maxMaterializedBytes), {
    onNone: () => DOCX_MAX_EXPANDED_BYTES,
    onSome: (limit) => Math.min(limit, DOCX_MAX_EXPANDED_BYTES)
  })

const extractDocx = Effect.fn("DocTextFileProcessingEngine.extractDocx")(function* (
  operation: ExtractFileOperation
): Effect.fn.Return<ExtractionResult, DocTextError> {
  const bytes = yield* sourceBytes(operation)
  const archive = yield* boundedDocx({ bytes, maxBytes: docxExpandedBudget(operation) })
  const result = yield* Effect.tryPromise({
    try: () => mammoth.extractRawText({ buffer: Buffer.from(archive) }),
    catch: extractionFailed
  })

  return ExtractionResult.make({
    engine: DocTextFileProcessingEngineDescriptor.name,
    engineVersion: DOC_TEXT_ENGINE_VERSION,
    format: operation.format,
    metadata: {},
    operationId: operation.operationId,
    sourceArtifactId: operation.source.id,
    text: result.value,
    warnings: A.map(result.messages, (message) => message.message)
  })
})

/**
 * Make the document text engine.
 *
 * **Details**
 *
 * Detection classifies the source from its extension, with full confidence for PDF and DOCX and none otherwise.
 * Extraction needs the caller's bytes. A PDF's text layer is read with unpdf, and a PDF with no text in it fails as
 * an empty text layer, since no OCR runs. A DOCX is checked against the archive limits (20 MiB of source, 8 MiB
 * expanded or the operation's smaller budget, 512 entries, a million XML nodes, a depth of 128), repacked, and read
 * with mammoth, whose messages become warnings. Any other format, and archive export, is refused.
 *
 * **Example** (Read the engine's descriptor)
 *
 * ```ts
 * import { makeDocTextFileProcessingEngine } from "@beep/doc-text/DocText"
 *
 * makeDocTextFileProcessingEngine().descriptor.name // => "doc-text-js"
 * ```
 *
 * @category constructors
 */
export const makeDocTextFileProcessingEngine = (): FileProcessingEngineShape => {
  const descriptor: FileProcessingEngineShape["descriptor"] = DocTextFileProcessingEngineDescriptor

  const detect: FileProcessingEngineShape["detect"] = Effect.fn("DocTextFileProcessingEngine.detect")(
    function* (operation): Effect.fn.Return<DetectionResult, FileProcessingOperationError> {
      const format = classifyFormatFromExtension(operation.source.extension)

      return DetectionResult.make({
        confidence: DocTextFileProcessingEngineDescriptor.supportsFormat(format) ? 1 : 0,
        engine: DocTextFileProcessingEngineDescriptor.name,
        format,
        operationId: operation.operationId,
        sourceArtifactId: operation.source.id,
        ...getSomesStruct({ mediaType: O.fromUndefinedOr(operation.source.mediaType) })
      })
    }
  )

  const exportArchive: FileProcessingEngineShape["exportArchive"] = Effect.fn(
    "DocTextFileProcessingEngine.exportArchive"
  )(function* (operation): Effect.fn.Return<never, FileProcessingOperationError> {
    return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
      artifactId: operation.source.id,
      engine: DocTextFileProcessingEngineDescriptor.name,
      format: operation.format,
      message: "The document text driver does not export archive children.",
      operationId: operation.operationId
    })
  })

  const extract: FileProcessingEngineShape["extract"] = Effect.fn("DocTextFileProcessingEngine.extract")(
    function* (operation): Effect.fn.Return<ExtractionResult, FileProcessingOperationError> {
      if (FileFormatFamily.is.PdfTextLayer(operation.format)) {
        return yield* extractPdf(operation).pipe(Effect.mapError(operationFailure(operation)))
      }
      if (FileFormatFamily.is.Docx(operation.format)) {
        return yield* extractDocx(operation).pipe(Effect.mapError(operationFailure(operation)))
      }
      return yield* FileProcessingOperationError.fromReason("UnsupportedFileFormat", {
        artifactId: operation.source.id,
        engine: DocTextFileProcessingEngineDescriptor.name,
        format: operation.format,
        message: `The document text driver does not support ${operation.format}.`,
        operationId: operation.operationId
      })
    }
  )

  return { descriptor, detect, exportArchive, extract }
}

/**
 * The document text engine.
 *
 * **Example** (Read the default engine's descriptor)
 *
 * ```ts
 * import { DocTextFileProcessingEngine } from "@beep/doc-text/DocText"
 *
 * DocTextFileProcessingEngine.descriptor.capabilities // => ["Detect", "ExtractText"]
 * ```
 *
 * @category constants
 */
export const DocTextFileProcessingEngine: FileProcessingEngineShape = makeDocTextFileProcessingEngine()
