/**
 * `inspect` and `annotations` over hand-built and pdf-lib PDFs: version, pages, fonts and annotations; exactly the
 * FlateDecode streams a strict inflate rejects, with indirect lengths, incremental updates, object and
 * cross-reference streams; the inflate budget and the container-marker budget; shared and cyclic descendant-font
 * graphs; and annotation rectangles in the top-left frame.
 *
 * @packageDocumentation
 */

import * as NodeZlib from "node:zlib"

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFRef, PDFString, StandardFonts } from "pdf-lib"

import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import type { PdfAnnotation } from "@beep/pdf-tools/PdfToolsModels"
import { PdfStructure, PdfToolsConfig, UndecodableStream } from "@beep/pdf-tools/PdfToolsModels"

import { fakeTools } from "./support/fakeTools.ts"
import {
  appendIncrementalUpdate,
  ascii,
  concatBytes,
  craftCairoStyleXrefStreamPdf,
  craftPdf,
  pageObjects,
  streamBody
} from "./support/pdfBytes.ts"

type Failure = PdfToolsError | PlatformError.PlatformError | S.SchemaError

type Needs = PdfTools | FileSystem.FileSystem | Path.Path | Scope.Scope

/** A stream object's body with a direct `/Length` and the given filter entry. */
const flateStream = (stream: { readonly filter: string; readonly data: Uint8Array }) =>
  streamBody({ dict: `<< /Length ${stream.data.length} /Filter ${stream.filter} >>`, data: stream.data })

/** A content stream that inflates cleanly. */
const validContent = NodeZlib.deflateSync(ascii("q 0 0 m 100 100 l S Q\n"))

/** A content stream cut by its last checksum byte, which a strict inflate rejects. */
const checksumCut = (() => {
  const whole = NodeZlib.deflateSync(ascii(Str.repeat(8)("BT /F1 12 Tf (FIG. 1) Tj ET\n")))
  return whole.subarray(0, whole.length - 1)
})()

/** A zlib stream whose Adler-32 ends in 0x0D, the byte pdf-lib drops as if it were the EOL before `endstream`. */
const endsInCarriageReturn = NodeZlib.deflateSync(ascii("q  Q\n"))

/** A one-stream PDF whose stream holds the given raw text. */
const markerPdf = (text: string) => {
  const data = ascii(text)
  return craftPdf([...pageObjects, streamBody({ dict: `<< /Length ${data.length} >>`, data })])
}

/** The structure of bytes written to a file in a scoped temp directory. */
const inspectBytes = Effect.fnUntraced(function* (file: {
  readonly name: string
  readonly bytes: Uint8Array
}): Effect.fn.Return<PdfStructure, Failure, Needs> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const dir = yield* fs.makeTempDirectoryScoped()
  const target = path.join(dir, file.name)
  yield* fs.writeFile(target, file.bytes)
  return yield* (yield* PdfTools).inspect(target)
})

/** The bytes of a pdf-lib document with one Helvetica font, its descendant-font graph changed as the test needs. */
const helveticaDocument = Effect.fnUntraced(function* (
  rewire: (doc: PDFDocument, fontRef: PDFRef) => void
): Effect.fn.Return<Uint8Array> {
  const doc = yield* Effect.promise(() => PDFDocument.create())
  const font = yield* Effect.promise(() => doc.embedFont(StandardFonts.Helvetica))
  doc.addPage([612, 792]).drawText("A", { font })
  yield* Effect.promise(() => doc.save({ useObjectStreams: false }))
  rewire(doc, font.ref)
  return yield* Effect.promise(() => doc.save({ useObjectStreams: false }))
})

const unexpectedEnd = (objectNumber: number) =>
  UndecodableStream.make({ objectNumber, generation: 0, reason: "unexpected end of file" })

describe("@beep/pdf-tools inspect", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "inspects a pdf-lib document: version, pages, fonts, annotations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const doc = yield* Effect.promise(() => PDFDocument.create())
        const font = yield* Effect.promise(() => doc.embedFont(StandardFonts.Helvetica))
        doc.addPage([612, 792]).drawText("FIG. 1", { x: 50, y: 50, font, size: 14 })
        doc.addPage([612, 792])
        const bytes = yield* Effect.promise(() => doc.save({ useObjectStreams: false }))
        const structure = yield* inspectBytes({ name: "doc.pdf", bytes })
        strictEqual(structure.headerVersion, "1.7")
        expect(A.map(structure.pages, (page) => [page.widthPt, page.heightPt])).toEqual([
          [612, 792],
          [612, 792]
        ])
        expect(A.map(structure.fonts, (entry) => [entry.name, entry.embedded])).toEqual([["Helvetica", false]])
        strictEqual(structure.annotationCount, 0)
        strictEqual(structure.hasOptionalContent, false)
        strictEqual(structure.encrypted, false)
        expect(structure.undecodableStreams).toEqual([])
        strictEqual(structure.streamCheck, "Complete")
        strictEqual(A.length(tools.scripted.spawns), 0)
      })
    )

    it.effect(
      "reports exactly the FlateDecode stream that a strict inflate rejects",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const hexTextNotZlibUnchecked = streamBody({
          dict: "<< /Length 5 /Filter [/ASCIIHexDecode /FlateDecode] >>",
          data: ascii("4142>")
        })
        const structure = yield* inspectBytes({
          name: "streams.pdf",
          bytes: craftPdf([
            ...pageObjects,
            flateStream({ filter: "/FlateDecode", data: validContent }),
            flateStream({ filter: "[/FlateDecode]", data: checksumCut }),
            hexTextNotZlibUnchecked
          ])
        })
        expect(structure.undecodableStreams).toEqual([unexpectedEnd(5)])
      })
    )

    it.effect(
      "reads a stream with an indirect /Length at that length, keeping a final 0x0D data byte",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const data = endsInCarriageReturn
        strictEqual(data[data.length - 1], 0x0d, 'Adler-32 of "q  Q\\n" ends in 0x0D, so the zlib stream does too')
        const bytes = craftPdf([
          ...pageObjects,
          streamBody({ dict: "<< /Length 5 0 R /Filter /FlateDecode >>", data }),
          `${data.length}`
        ])
        const parsed = (yield* Effect.promise(() => PDFDocument.load(bytes))).context.lookup(PDFRef.of(4))
        strictEqual(
          parsed instanceof PDFRawStream ? parsed.contents.length : -1,
          data.length - 1,
          "pdf-lib alone cuts the 0x0D as if it were the EOL before `endstream`"
        )
        const structure = yield* inspectBytes({ name: "indirect-length.pdf", bytes })
        expect(structure.undecodableStreams).toEqual([])
      })
    )

    it.effect(
      "judges a stream on pdf-lib's own bytes when no definition in the file fits its indirect /Length",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const structure = yield* inspectBytes({
          name: "wrong-length.pdf",
          bytes: craftPdf([
            ...pageObjects,
            streamBody({ dict: "<< /Length 5 0 R /Filter /FlateDecode >>", data: checksumCut }),
            `${checksumCut.length + 5}`,
            streamBody({ dict: "<< /Length 7 0 R /Filter /FlateDecode >>", data: validContent }),
            `${validContent.length - 3}`
          ])
        })
        expect(
          structure.undecodableStreams,
          'read at its declared length, object 4 would fail "incorrect data check" and object 6 would fail too'
        ).toEqual([unexpectedEnd(4)])
        strictEqual(structure.streamCheck, "Complete")
      })
    )

    it.effect(
      "re-reads an indirect-/Length stream only from the definition pdf-lib kept",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const data = endsInCarriageReturn
        const staleSharesPdfLibPrefix = Uint8Array.from(data)
        staleSharesPdfLibPrefix[staleSharesPdfLibPrefix.length - 1] = 0x0e
        const updated = yield* inspectBytes({
          name: "updated.pdf",
          bytes: appendIncrementalUpdate({
            pdf: craftPdf([
              ...pageObjects,
              streamBody({ dict: "<< /Length 5 0 R /Filter /FlateDecode >>", data: staleSharesPdfLibPrefix }),
              `${data.length}`
            ]),
            objectNumber: 4,
            body: streamBody({ dict: "<< /Length 5 0 R /Filter /FlateDecode >>", data })
          })
        })
        expect(
          updated.undecodableStreams,
          "the newest definition is the one read, not the stale one before it"
        ).toEqual([])

        const quotedFakeObject4Header = concatBytes([
          ascii("4 0 obj\n<< /Length 5 0 R /Filter /FlateDecode >>\nstream\n"),
          new Uint8Array(data.length).fill(0x41),
          ascii("\nendstream\nendobj")
        ])
        const quoting = yield* inspectBytes({
          name: "quoting.pdf",
          bytes: craftPdf([
            ...pageObjects,
            streamBody({ dict: "<< /Length 5 0 R /Filter /FlateDecode >>", data }),
            `${data.length}`,
            streamBody({ dict: `<< /Length ${quotedFakeObject4Header.length} >>`, data: quotedFakeObject4Header })
          ])
        })
        expect(
          quoting.undecodableStreams,
          "the quoted bytes fit the length and end at `endstream`, but are not the bytes pdf-lib parsed"
        ).toEqual([])
      })
    )

    it.effect(
      "returns partial discovery for dense hostile container-marker text within its work budget",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        for (const marker of ["/ObjStm", "/XRef"]) {
          const structure = yield* inspectBytes({
            name: marker === "/XRef" ? "xref-markers.pdf" : "object-markers.pdf",
            bytes: markerPdf(A.join(A.replicate(`% 1 0 obj ${marker}`, 16_000), "\n"))
          })
          strictEqual(structure.streamCheck, "Complete")
          strictEqual(structure.containerDiscovery, "LimitReached")
          expect(structure.undecodableStreams).toEqual([])
          strictEqual(A.length(structure.pages), 1)
        }
      })
    )

    it.effect(
      "accepts valid loaded PDFs containing more than 128 irrelevant mixed markers",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const bytes = markerPdf(A.join(A.replicate("/ObjStm /XRef /XRefStm", 129), "\n"))
        strictEqual((yield* Effect.promise(() => PDFDocument.load(bytes))).getPageCount(), 1)
        const structure = yield* inspectBytes({ name: "mixed-markers.pdf", bytes })
        strictEqual(structure.streamCheck, "Complete")
        strictEqual(structure.containerDiscovery, "LimitReached")
        expect(structure.undecodableStreams).toEqual([])
        strictEqual(A.length(structure.pages), 1)
      })
    )

    it.effect(
      "bounds failed header discovery across long digit and whitespace runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const structure = yield* inspectBytes({
          name: "failed-long-header.pdf",
          bytes: markerPdf(A.join([Str.repeat(200_000)("9"), Str.repeat(200_000)(" "), "0 nope /ObjStm /XRef"], ""))
        })
        strictEqual(structure.streamCheck, "Complete")
        expect(structure.undecodableStreams).toEqual([])
      })
    )

    it.effect(
      "defaults the additive discovery status for existing structure payloads",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
        const input = {
          headerVersion: "1.7",
          pages: [],
          fonts: [],
          annotationCount: 0,
          hasOptionalContent: false,
          encrypted: false,
          undecodableStreams: [],
          streamCheck: "Complete"
        } as const
        const structure = yield* S.decodeEffect(PdfStructure)(input)
        strictEqual(structure.containerDiscovery, "Complete")
        strictEqual(PdfStructure.make(input).containerDiscovery, "Complete")
      })
    )

    it.effect(
      "shares the raw discovery budget across families and reports the exact boundary",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        for (const count of [64, 65]) {
          const structure = yield* inspectBytes({
            name: `boundary-${count}.pdf`,
            bytes: markerPdf(A.join(A.appendAll(A.replicate("/ObjStm", count), A.replicate("/XRef", 64)), "\n"))
          })
          strictEqual(structure.containerDiscovery, count === 64 ? "Complete" : "LimitReached")
          strictEqual(structure.streamCheck, "Complete")
          strictEqual(A.length(structure.pages), 1)
        }
      })
    )

    it.effect(
      "checks object and cross-reference streams, which pdf-lib decodes without adding them to the document",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const topLevel = [...pageObjects, flateStream({ filter: "/FlateDecode", data: validContent })]
        const packed = ["<< /Producer (beep) >>"]
        const whole = (zlib: Uint8Array) => zlib
        const cutLastByte = (zlib: Uint8Array) => zlib.subarray(0, zlib.length - 1)
        const intact = yield* inspectBytes({
          name: "whole.pdf",
          bytes: craftCairoStyleXrefStreamPdf({ topLevel, packed, shapeObjStm: whole, shapeXref: whole })
        })
        expect(intact.undecodableStreams).toEqual([])
        strictEqual(intact.streamCheck, "Complete")
        strictEqual(intact.containerDiscovery, "Complete")

        const cutBytes = craftCairoStyleXrefStreamPdf({
          topLevel,
          packed,
          shapeObjStm: cutLastByte,
          shapeXref: cutLastByte
        })
        const loaded = yield* Effect.promise(() => PDFDocument.load(cutBytes, { updateMetadata: false }))
        assertTrue(
          loaded.context.lookup(PDFRef.of(6)) instanceof PDFDict,
          "pdf-lib ignores the checksum: it reads the packed object"
        )
        strictEqual(loaded.context.lookup(PDFRef.of(5)), undefined, "pdf-lib keeps neither stream as an object")
        strictEqual(loaded.context.lookup(PDFRef.of(8)), undefined, "pdf-lib keeps neither stream as an object")
        const structure = yield* inspectBytes({ name: "cut.pdf", bytes: cutBytes })
        strictEqual(A.length(structure.pages), 1)
        expect(
          structure.undecodableStreams,
          "object stream 5 (indirect /Length 7 0 R) and cross-reference stream 8 each lose their last checksum byte"
        ).toEqual([unexpectedEnd(5), unexpectedEnd(8)])
        strictEqual(structure.streamCheck, "Complete")
      })
    )

    it.effect(
      "inspects shared descendant-font graphs without exponential revisits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const bytes = yield* helveticaDocument((doc, fontRef) => {
          let child = doc.context.register(doc.context.obj({}))
          for (const _ of A.range(1, 22))
            child = doc.context.register(doc.context.obj({ DescendantFonts: [child, child] }))
          doc.context.lookup(fontRef, PDFDict).set(PDFName.of("DescendantFonts"), doc.context.obj([child, child]))
        })
        const started = performance.now()
        const structure = yield* inspectBytes({ name: "shared-font.pdf", bytes })
        expect(A.map(structure.fonts, (entry) => entry.embedded)).toEqual([false])
        expect(performance.now() - started).toBeLessThan(2_000)
      })
    )

    it.effect(
      "rejects cyclic descendant-font graphs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | PdfStructure, Needs> {
        const bytes = yield* helveticaDocument((doc, fontRef) => {
          doc.context.lookup(fontRef, PDFDict).set(PDFName.of("DescendantFonts"), doc.context.obj([fontRef]))
        })
        const error = yield* Effect.flip(inspectBytes({ name: "cyclic-font.pdf", bytes }))
        assertTrue(Str.includes("Cyclic PDF descendant-font graph")(error.message))
      })
    )
  })
})

describe("@beep/pdf-tools inspect under a small inflate limit", () => {
  const limit = 1536 * 1024
  const zeroMiBChecksumCut = (() => {
    const whole = NodeZlib.deflateSync(new Uint8Array(1024 * 1024))
    return whole.subarray(0, whole.length - 1)
  })()
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({ maxInflatedBytes: limit }) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "stops the stream check at the limit and still reports every other fact",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const large = NodeZlib.deflateSync(new Uint8Array(2 * 1024 * 1024))
        const structure = yield* inspectBytes({
          name: "large.pdf",
          bytes: craftPdf([
            ...pageObjects,
            flateStream({ filter: "/FlateDecode", data: validContent }),
            flateStream({ filter: "/FlateDecode", data: large }),
            flateStream({ filter: "/FlateDecode", data: zeroMiBChecksumCut })
          ])
        })
        strictEqual(structure.headerVersion, "1.6")
        expect(A.map(structure.pages, (page) => [page.widthPt, page.heightPt])).toEqual([[612, 792]])
        strictEqual(structure.encrypted, false)
        expect(structure.undecodableStreams).toEqual([])
        strictEqual(structure.streamCheck, "LimitReached")
      })
    )

    it.effect(
      "charges a failed inflate the most its input could have produced",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        expect(
          zeroMiBChecksumCut.length * 1032,
          "the first cut stream is charged 1032 bytes per input byte"
        ).toBeLessThan(limit)
        expect(
          limit - zeroMiBChecksumCut.length * 1032,
          "the first cut stream leaves less than the 1 MiB the second inflates to"
        ).toBeLessThan(1024 * 1024)
        const structure = yield* inspectBytes({
          name: "bombs.pdf",
          bytes: craftPdf([
            ...pageObjects,
            flateStream({ filter: "/FlateDecode", data: validContent }),
            flateStream({ filter: "/FlateDecode", data: zeroMiBChecksumCut }),
            flateStream({ filter: "/FlateDecode", data: zeroMiBChecksumCut }),
            flateStream({ filter: "/FlateDecode", data: validContent })
          ])
        })
        expect(structure.undecodableStreams).toEqual([unexpectedEnd(5)])
        strictEqual(structure.streamCheck, "LimitReached")
      })
    )
  })
})

describe("@beep/pdf-tools inspect under an inflate limit above the runtime's buffer limit", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({ maxInflatedBytes: 2 ** 33 }) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "checks every stream, flagging only the truncated one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const structure = yield* inspectBytes({
          name: "large-limit.pdf",
          bytes: craftPdf([
            ...pageObjects,
            flateStream({ filter: "/FlateDecode", data: validContent }),
            flateStream({ filter: "/FlateDecode", data: checksumCut })
          ])
        })
        expect(structure.undecodableStreams).toEqual([unexpectedEnd(5)])
        strictEqual(
          structure.streamCheck,
          "Complete",
          "the limit sits past the 4 GiB inflate Bun refuses, so no stream is skipped"
        )
      })
    )
  })
})

describe("@beep/pdf-tools annotations", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "reads annotation objects with rectangles in the top-left frame",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const file = path.join(dir, "comments.pdf")
        const doc = yield* Effect.promise(() => PDFDocument.create())
        doc.addPage([612, 792])
        const page = doc.addPage([612, 792])
        const note = doc.context.obj({
          Type: "Annot",
          Subtype: "Text",
          Rect: [92, 720, 72, 700],
          Contents: PDFString.of("Rotate this view"),
          T: PDFHexString.fromText("Reviewer")
        })
        const noRect = doc.context.obj({ Type: "Annot", Subtype: "Text", Contents: PDFString.of("lost") })
        const highlight = doc.context.obj({ Type: "Annot", Subtype: "Highlight", Rect: [10, 10, 20, 30] })
        page.node.addAnnot(doc.context.register(note))
        page.node.addAnnot(doc.context.register(noRect))
        page.node.addAnnot(doc.context.register(highlight))
        const saved = yield* Effect.promise(() => doc.save({ useObjectStreams: false }))
        yield* fs.writeFile(file, saved)
        const annotations = yield* (yield* PdfTools).annotations(file)
        expect(A.map(annotations, (annotation) => [annotation.page, annotation.subtype])).toEqual([
          [2, "Text"],
          [2, "Highlight"]
        ])
        const [first, second] = annotations
        assertDefined(first)
        assertDefined(second)
        expect([first.rect.xMin, first.rect.yMin, first.rect.xMax, first.rect.yMax]).toEqual([72, 72, 92, 92])
        assertSome(first.contents, "Rotate this view")
        assertSome(first.author, "Reviewer")
        assertNone(second.contents)
        strictEqual(A.length(tools.scripted.spawns), 0)
      })
    )

    it.effect(
      "reports Parse for a file pdf-lib cannot read",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | ReadonlyArray<PdfAnnotation>, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const file = path.join(dir, "not.pdf")
        yield* fs.writeFileString(file, "not a pdf")
        const error = yield* Effect.flip((yield* PdfTools).annotations(file))
        strictEqual(error.reason, "Parse")
      })
    )
  })
})
