/**
 * The document text engine reads PDF text layers and DOCX files, refuses a DOCX that breaks the archive limits
 * before mammoth sees it, follows relationships as mammoth does, and its error schemas round-trip.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Document, Packer, Paragraph, TextRun } from "docx"
import { Zip, ZipDeflate, ZipPassThrough, strToU8, zipSync } from "fflate"
import { PDFDocument, StandardFonts } from "pdf-lib"

import { DOC_TEXT_ENGINE_VERSION, DocTextFileProcessingEngine } from "@beep/doc-text/DocText"
import { DocTextError, DocTextErrorOptions, DocTextErrorReason } from "@beep/doc-text/DocTextError"
import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import type { ExtractionResult } from "@beep/file-processing/Extraction/Extraction"
import type {
  FileProcessingOperationError,
  FileProcessingOperationErrorReason
} from "@beep/file-processing/Operation/Operation"
import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import type { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PosixPath } from "@beep/schema/PosixPath"
import { getSomesStruct } from "@beep/utils/Option"

import { fcRuns } from "./support/fcRuns.ts"

type Failure = S.SchemaError | FileProcessingOperationError

/** A source's bytes, its file ending and format, and optionally the operation's materialized-bytes budget. */
interface DocumentFixture {
  readonly bytes: Uint8Array
  readonly extension: string
  readonly format: FileFormatFamily
  readonly maxMaterializedBytes?: number
}

/** A DOCX source, and optionally the operation's materialized-bytes budget. */
interface DocxFixture {
  readonly bytes: Uint8Array
  readonly maxMaterializedBytes?: number
}

const documentOperation = Effect.fnUntraced(function* (
  fixture: DocumentFixture
): Effect.fn.Return<ExtractFileOperation, S.SchemaError> {
  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const name = `fixture.${fixture.extension}`
  const relativePath = yield* S.decodeEffect(PosixPath)(name)

  return ExtractFileOperation.make({
    format: fixture.format,
    operationId,
    operationKind: "Extract",
    preference: { engine: "Tika" },
    source: SourceArtifact.make({
      bytes: fixture.bytes,
      digest,
      extension: fixture.extension,
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "Synthetic", value: relativePath }),
      name,
      relativePath,
      sizeBytes: S.Natural.make(fixture.bytes.byteLength)
    }),
    ...getSomesStruct({ maxMaterializedBytes: O.fromUndefinedOr(fixture.maxMaterializedBytes) })
  })
})

const extractDocument = Effect.fnUntraced(function* (
  fixture: DocumentFixture
): Effect.fn.Return<ExtractionResult, Failure> {
  const operation = yield* documentOperation(fixture)
  return yield* DocTextFileProcessingEngine.extract(operation)
})

const refuseDocument = Effect.fnUntraced(function* (
  fixture: DocumentFixture
): Effect.fn.Return<FileProcessingOperationError, ExtractionResult | S.SchemaError> {
  const operation = yield* documentOperation(fixture)
  return yield* Effect.flip(DocTextFileProcessingEngine.extract(operation))
})

/** The text the engine extracts from a DOCX. */
const docxText = Effect.fnUntraced(function* (fixture: DocxFixture): Effect.fn.Return<O.Option<string>, Failure> {
  const result = yield* extractDocument({ ...fixture, extension: "docx", format: "Docx" })
  return O.fromUndefinedOr(result.text)
})

/** The reason the engine refuses a DOCX with. */
const docxRefusal = Effect.fnUntraced(function* (
  fixture: DocxFixture
): Effect.fn.Return<FileProcessingOperationErrorReason, ExtractionResult | S.SchemaError> {
  const error = yield* refuseDocument({ ...fixture, extension: "docx", format: "Docx" })
  return error.reason
})

const makePdf = Effect.fnUntraced(function* (lines: ReadonlyArray<string>): Effect.fn.Return<Uint8Array> {
  const document = yield* Effect.promise(() => PDFDocument.create())
  const font = yield* Effect.promise(() => document.embedFont(StandardFonts.Helvetica))
  const page = document.addPage()
  A.forEach(lines, (line) => page.drawText(line, { font }))
  return yield* Effect.promise(() => document.save())
})

const makeDocx = (text: string): Effect.Effect<Uint8Array> =>
  Effect.promise(() =>
    Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph({ children: [new TextRun(text)] })] }] }))
  )

const PACKAGE_RELATIONSHIPS = "http://schemas.openxmlformats.org/package/2006/relationships"
const OFFICE_RELATIONSHIPS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/"

const documentXml = (text: string): string =>
  `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`

const stylesXml = '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>'

/** An XML part of one element holding `count` empty children. */
const manyNodes = (count: number): string => `<p>${Str.repeat(count)("<p/>")}</p>`

const overNodeLimit = manyNodes(1_000_001)

const relationshipsXml = (body: string): string =>
  `<Relationships xmlns="${PACKAGE_RELATIONSHIPS}">${body}</Relationships>`

const relationshipXml = (relationship: {
  readonly id: string
  readonly target: string
  readonly type: string
}): string =>
  `<Relationship Id="${relationship.id}" Type="${OFFICE_RELATIONSHIPS}${relationship.type}" Target="${relationship.target}"/>`

const mainRelationships = (target: string): string =>
  relationshipsXml(relationshipXml({ id: "main", target, type: "officeDocument" }))

const textParts = (parts: R.ReadonlyRecord<string, string>): Record<string, Uint8Array> =>
  R.map(parts, (text) => strToU8(text))

const zipText = (parts: R.ReadonlyRecord<string, string>): Uint8Array => zipSync(textParts(parts))

/** A one-member archive written as a stream, so its sizes follow the data in a data descriptor. */
const streamedDocx = (member: { readonly content: string; readonly stored: boolean }): Uint8Array => {
  let chunks: ReadonlyArray<Uint8Array> = []
  let failed = false
  const archive = new Zip((error, data) => {
    if (P.isNotNull(error)) {
      failed = true
    }
    chunks = A.append(chunks, data)
  })
  const part = member.stored ? new ZipPassThrough("word/document.xml") : new ZipDeflate("word/document.xml")
  archive.add(part)
  part.push(strToU8(member.content), true)
  archive.end()
  return failed ? new Uint8Array(0) : new Uint8Array(A.flatMap(chunks, (chunk) => A.fromIterable(chunk)))
}

/** One local or central-directory header of a ZIP archive. */
interface ZipHeader {
  readonly bytes: Uint8Array
  readonly central: boolean
  readonly offset: number
  readonly view: DataView
}

const LOCAL_HEADER = 0x04034b50
const CENTRAL_HEADER = 0x02014b50

/** The header at an offset and where the next one starts, read before any change to the header. */
const headerAt = (at: {
  readonly bytes: Uint8Array
  readonly offset: number
  readonly view: DataView
}): O.Option<readonly [ZipHeader, number]> => {
  if (at.offset + 4 > at.bytes.byteLength) {
    return O.none()
  }
  const u16 = (field: number): number => at.view.getUint16(at.offset + field, true)
  const signature = at.view.getUint32(at.offset, true)
  if (signature === LOCAL_HEADER) {
    const next = at.offset + 30 + u16(26) + u16(28) + at.view.getUint32(at.offset + 18, true)
    return O.some([{ ...at, central: false }, next] as const)
  }
  if (signature === CENTRAL_HEADER) {
    return O.some([{ ...at, central: true }, at.offset + 46 + u16(28) + u16(30) + u16(32)] as const)
  }
  return O.none()
}

/** Change each header of an archive in place, in order, and return the archive. */
const alterZipHeaders =
  (change: (header: ZipHeader) => void) =>
  (bytes: Uint8Array): Uint8Array => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const visit = (offset: number): void =>
      O.match(headerAt({ bytes, offset, view }), {
        onNone: () => undefined,
        onSome: ([header, next]) => {
          change(header)
          visit(next)
        }
      })
    visit(0)
    return bytes
  }

const entryName = (header: ZipHeader): Uint8Array => {
  const start = header.offset + (header.central ? 46 : 30)
  const length = header.view.getUint16(header.offset + (header.central ? 28 : 26), true)
  return header.bytes.subarray(start, start + length)
}

/** Rename an entry of the same name length, in the central directory only or in every header. */
const renameEntry =
  (rename: { readonly centralOnly: boolean; readonly from: string; readonly to: string }) =>
  (header: ZipHeader): void => {
    const name = entryName(header)
    if ((header.central || !rename.centralOnly) && new TextDecoder().decode(name) === rename.from) {
      name.set(strToU8(rename.to))
    }
  }

/** UTF-16 little-endian bytes of a text in the Basic Multilingual Plane, after a byte-order mark. */
const utf16WithBom = (text: string): Uint8Array =>
  new Uint8Array(
    A.appendAll(
      [0xff, 0xfe],
      A.flatMap(A.getSomes(A.makeBy(Str.length(text), (index) => Str.charCodeAt(text, index))), (unit) => [
        unit & 0xff,
        unit >> 8
      ])
    )
  )

const runHeavyDocument = (pages: number): string => {
  const paragraph = `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr>${Str.repeat(30)(
    '<w:r><w:rPr><w:b w:val="0"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">ordinary contract text </w:t></w:r>'
  )}</w:p>`
  const body = Str.repeat(pages)(`${Str.repeat(12)(paragraph)}<w:p><w:r><w:br w:type="page"/></w:r></w:p>`)
  return `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`
}

const embeddedImageDocument =
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body><w:p><w:r><w:t>document with embedded photos</w:t></w:r></w:p><w:p><w:r><w:drawing><wp:inline><wp:docPr id="1" name="photo"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="photo1"/></pic:blipFill></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:body></w:document>'

const denseRelationships = A.join(
  A.makeBy(30_000, (index) =>
    index % 2 === 0
      ? relationshipXml({ id: `r${index}`, target: "styles", type: "styles" })
      : `<Relationship Id="r${index}" Type="ignored-type-${index}" Target="ignored"/>`
  ),
  ""
)

const roundTrip = <T, E>(schema: S.Codec<T, E>) =>
  Effect.fnUntraced(function* (value: T): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(schema)(value)
    const decoded = yield* S.decodeUnknownEffect(schema)(encoded)
    const reencoded = yield* S.encodeEffect(schema)(decoded)
    deepStrictEqual(reencoded, encoded)
    assertTrue(S.toEquivalence(schema)(decoded, value))
  })

describe("@beep/doc-text DOCX limits", () => {
  it.effect.each([
    {
      archive: () => zipText({ "word/document.xml": `<document>${Str.repeat(9 * 1024 * 1024)("a")}</document>` }),
      name: "expanded bytes"
    },
    {
      archive: () => zipText({ "word/document.xml": `<document>${Str.repeat(1_000_001)("<p/>")}</document>` }),
      name: "XML nodes"
    },
    {
      archive: () => zipText({ "word/document.xml": `${Str.repeat(129)("<p>")}${Str.repeat(129)("</p>")}` }),
      name: "XML depth"
    },
    {
      archive: () =>
        zipText({ "word/document.xml": '<!DOCTYPE document [<!ENTITY x "expanded">]><document>&x;</document>' }),
      name: "a DTD"
    },
    {
      archive: () =>
        alterZipHeaders((header) => header.view.setUint32(header.offset + (header.central ? 24 : 22), 1, true))(
          zipText({ "word/document.xml": `<p>${Str.repeat(9 * 1024 * 1024)("a")}</p>` })
        ),
      name: "expanded bytes that ZIP length declarations understate"
    },
    {
      archive: () => zipSync(R.fromEntries(A.makeBy(513, (index) => [`part-${index}`, new Uint8Array(0)] as const))),
      name: "entry count"
    },
    {
      archive: () => zipText({ "word/document.xml": manyNodes(500_001), "word/styles.xml": manyNodes(500_001) }),
      name: "aggregate XML nodes"
    },
    {
      archive: () =>
        zipText({
          "word/document.xml": `<p ${A.join(
            A.makeBy(1_000_001, (index) => `a${index}="x"`),
            " "
          )}/>`
        }),
      name: "XML attributes"
    },
    {
      archive: () =>
        zipText({ "_rels/.rels": mainRelationships("word/payload.bin"), "word/payload.bin": overNodeLimit }),
      name: "relationship-targeted XML without an XML extension"
    },
    {
      archive: () => streamedDocx({ content: `<p>${Str.repeat(9 * 1024 * 1024)("a")}</p>`, stored: false }),
      name: "data-descriptor entries with no local size declarations"
    },
    {
      archive: () =>
        zipText({ "_rels/.rels": mainRelationships("/custom/document.part"), "custom/document.part": overNodeLimit }),
      name: "a root-absolute custom main, found as Mammoth finds it"
    },
    {
      archive: () =>
        zipText({
          "_rels/.rels": mainRelationships("custom/document%2Epart"),
          "custom/document%2Epart": overNodeLimit
        }),
      name: "a literal percent-encoded custom main, found as Mammoth finds it"
    }
  ])(
    "refuses a DOCX over its limit on $name before Mammoth extraction",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* docxRefusal({ bytes: row.archive() })
      strictEqual(reason, "OutputLimitExceeded")
    })
  )

  it.effect.each([
    { partName: "nested/deep/styles.part", target: "styles.part" },
    { partName: "custom/styles.part", target: "/custom/styles.part" },
    { partName: "nested/deep/styles%2Epart", target: "styles%2Epart" }
  ])(
    "budgets nested custom document styles at $target",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* docxRefusal({
        bytes: zipText({
          "_rels/.rels": mainRelationships("nested/deep/main.part"),
          "nested/deep/main.part": documentXml("safe document"),
          "nested/deep/_rels/main.part.rels": relationshipsXml(
            relationshipXml({ id: "styles", target: row.target, type: "styles" })
          ),
          [row.partName]: overNodeLimit
        })
      })
      strictEqual(reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "honors the caller's smaller expanded-byte budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const bytes = zipText({ "word/document.xml": documentXml(Str.repeat(16_384)("a")) })
      assertTrue(bytes.byteLength < 4_096)
      const reason = yield* docxRefusal({ bytes, maxMaterializedBytes: 4_096 })
      strictEqual(reason, "OutputLimitExceeded")
    })
  )
})

describe("@beep/doc-text DOCX refusals", () => {
  it.effect.each([
    {
      archive: () => zipText({ "word/../word/document.xml": documentXml("ambiguous") }),
      name: "a JSZip-normalized name with .."
    },
    {
      archive: () => zipText({ "word//document.xml": documentXml("ambiguous") }),
      name: "a JSZip-normalized name with //"
    },
    {
      archive: () => zipText({ "word/./document.xml": documentXml("ambiguous") }),
      name: "a JSZip-normalized name with ."
    },
    { archive: () => zipText({ "word/document.xml": "<w:document><w:body></w:document>" }), name: "malformed XML" },
    {
      archive: () =>
        alterZipHeaders(renameEntry({ centralOnly: false, from: "word/payload0.bin", to: "word/document.xml" }))(
          zipText({ "word/document.xml": documentXml("safe"), "word/payload0.bin": documentXml("other") })
        ),
      name: "duplicate local names, instead of letting JSZip overwrite a part"
    },
    {
      archive: () => zipSync({ "word/document.xml": utf16WithBom(documentXml("Unicode café 文書")) }),
      name: "UTF-16 XML, keeping Mammoth's UTF-8 reading"
    },
    ...A.map(["../custom.part", "./custom.part", "custom%2Epart", "custom//part"], (target) => ({
      archive: () =>
        zipText({
          "_rels/.rels": mainRelationships(target),
          "custom.part": documentXml("unselected normalized target"),
          "custom/part": documentXml("unselected collapsed target")
        }),
      name: `the unsupported main target ${target}, instead of normalizing it`
    })),
    {
      archive: () => {
        const bytes = zipText({ "word/document.xml": documentXml("safe") })
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        return bytes.subarray(0, 30 + view.getUint16(26, true) + view.getUint16(28, true) + 1)
      },
      name: "a truncated compressed member"
    }
  ])(
    "refuses $name as an extraction failure",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const reason = yield* docxRefusal({ bytes: row.archive() })
      strictEqual(reason, "FileExtractionFailed")
    })
  )
})

describe("@beep/doc-text DOCX text", () => {
  it.effect.each([
    {
      archive: () => streamedDocx({ content: documentXml("stored streamed"), stored: true }),
      expected: "stored streamed",
      name: "a stored data-descriptor entry that a local-header-only ZIP decoder cannot frame"
    },
    {
      archive: () =>
        alterZipHeaders(renameEntry({ centralOnly: true, from: "word/payload0.bin", to: "word/document.xml" }))(
          zipText({ "word/document.xml": documentXml("validated safe text"), "word/payload0.bin": overNodeLimit })
        ),
      expected: "validated safe text",
      name: "a document part chosen without trusting central-directory names"
    },
    {
      archive: () =>
        alterZipHeaders((header) => {
          if (header.central) {
            header.view.setUint32(header.offset + 24, 0xfffffff0, true)
          }
        })(zipText({ "word/document.xml": documentXml("safe text") })),
      expected: "safe text",
      name: "an archive whose central directory claims a huge expansion"
    },
    {
      archive: () =>
        zipSync(
          R.set(
            textParts({
              "[Content_Types].xml":
                '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>',
              "word/_rels/document.xml.rels": relationshipsXml(
                relationshipXml({ id: "photo1", target: "media/photo.png", type: "image" })
              ),
              "word/document.xml": embeddedImageDocument
            }),
            "word/media/photo.png",
            new Uint8Array(10 * 1024 * 1024)
          )
        ),
      expected: "document with embedded photos",
      name: "a referenced 10 MiB embedded image, without expanding media"
    },
    {
      archive: () =>
        zipText({
          "_rels/.rels": mainRelationships("custom/main"),
          "custom/_rels/main.rels": relationshipsXml(
            relationshipXml({ id: "styles", target: "styles", type: "styles" })
          ),
          "custom/main": documentXml("extensionless document text"),
          "custom/styles": stylesXml
        }),
      expected: "extensionless document text",
      name: "extensionless main and styles targets, found as Mammoth finds them"
    },
    {
      archive: () =>
        zipText({
          "word/_rels/document.xml.rels": relationshipsXml(
            `${relationshipXml({ id: "missing", target: "missing", type: "styles" })}${denseRelationships}${relationshipXml({ id: "later", target: "later", type: "styles" })}`
          ),
          "word/document.xml": documentXml("dense relationship text"),
          "word/later": "<!DOCTYPE rejected><invalid/>",
          "word/styles": stylesXml
        }),
      expected: "dense relationship text",
      name: "dense repeated and arbitrary relationship types, the first existing target kept"
    },
    {
      archive: () =>
        zipText({
          "_rels/.rels": mainRelationships("nested/deep/main.part"),
          "nested/custom.part": overNodeLimit,
          "nested/deep/_rels/main.part.rels": relationshipsXml(
            relationshipXml({ id: "styles", target: "../custom.part", type: "styles" })
          ),
          "nested/deep/main.part": documentXml("nested document text")
        }),
      expected: "nested document text",
      name: "unsupported parent-relative styles left unread under nested relationships"
    }
  ])(
    "extracts $name",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, Failure> {
      const text = yield* docxText({ bytes: row.archive() })
      assertTrue(text.pipe(O.exists(Str.includes(row.expected))))
    })
  )

  it.effect.each([20, 60])(
    "extracts an ordinary %d-page run-heavy document above the former node cap",
    Effect.fnUntraced(function* (pages): Effect.fn.Return<void, Failure> {
      const text = yield* docxText({
        bytes: zipText({
          "word/document.xml": runHeavyDocument(pages),
          "word/fontTable.xml": "<ignored>",
          "word/settings.xml": "<!DOCTYPE ignored><settings/>",
          "word/theme/theme1.xml": `<theme>${Str.repeat(1_000_001)("<p/>")}</theme>`
        })
      })
      // Parts Mammoth never reads must not consume the XML budget or be inflated.
      assertTrue(text.pipe(O.exists(Str.includes("ordinary contract text"))))
      assertTrue(text.pipe(O.exists((value) => Str.length(value) > pages * 5_000)))
    })
  )

  it.effect(
    "keeps custom document relationships and leaves the caller's binary members untouched",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const bytes = zipSync(
        R.set(
          textParts({
            "_rels/.rels": mainRelationships("word/main.part"),
            "word/main.part": documentXml("custom document text")
          }),
          "word/media/image.png",
          new Uint8Array([137, 80, 78, 71, 60, 0, 255])
        )
      )
      const original = new Uint8Array(bytes)
      const text = yield* docxText({ bytes })
      assertTrue(text.pipe(O.exists(Str.includes("custom document text"))))
      deepStrictEqual(bytes, original)
    })
  )
})

describe("@beep/doc-text tolerant namespace resolution", () => {
  it.effect.each([
    {
      expected: "many namespaces\n\n",
      name: "20000 namespace declarations on one root, within the XML budget",
      parts: {
        "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types" ${A.join(
          A.makeBy(20_000, (index) => `xmlns:p${index}=""`),
          " "
        )}/>`,
        "word/document.xml": documentXml("many namespaces")
      }
    },
    {
      expected: "prefix tolerant text\n\n",
      name: "an undeclared extension prefix",
      parts: {
        "word/document.xml":
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p w14:paraId="1A2B3C4D"><w:r><w:t>prefix tolerant text</w:t></w:r></w:p></w:body></w:document>'
      }
    },
    {
      expected: "prefix tolerant text\n\n",
      name: "a declared extension prefix",
      parts: {
        "word/document.xml":
          '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"><w:body><w:p w14:paraId="1A2B3C4D"><w:r><w:t>prefix tolerant text</w:t></w:r></w:p></w:body></w:document>'
      }
    }
  ])(
    "keeps Mammoth's raw text for a DOCX with $name",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, Failure> {
      const text = yield* docxText({ bytes: zipText(row.parts) })
      assertSome(text, row.expected)
    })
  )

  it.effect.each([
    {
      name: "an arbitrary prefix binding",
      relationships:
        '<pr:Relationships xmlns:pr="http://schemas.openxmlformats.org/package/2006/relationships"><pr:Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="custom/main.part"/></pr:Relationships>',
      selected: true
    },
    {
      name: "a wrong-namespace default binding",
      relationships:
        '<Relationships xmlns="urn:example:not-relationships"><Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="custom/main.part"/></Relationships>',
      selected: false
    },
    {
      name: "an undeclared relationship prefix",
      relationships:
        '<pr:Relationships><pr:Relationship Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="custom/main.part"/></pr:Relationships>',
      selected: false
    },
    {
      name: "a prefix rebound to the wrong namespace on the child",
      relationships:
        '<pr:Relationships xmlns:pr="http://schemas.openxmlformats.org/package/2006/relationships"><pr:Relationship xmlns:pr="urn:example:not-relationships" Id="main" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="custom/main.part"/></pr:Relationships>',
      selected: false
    }
  ])(
    "selects relationships namespace-correctly with $name",
    Effect.fnUntraced(function* (row): Effect.fn.Return<void, Failure> {
      const text = yield* docxText({
        bytes: zipText({
          "_rels/.rels": row.relationships,
          "custom/main.part": documentXml("selected custom text"),
          "word/document.xml": documentXml("conventional fallback text")
        })
      })
      const expected = row.selected ? "selected custom text" : "conventional fallback text"
      assertTrue(text.pipe(O.exists(Str.includes(expected))))
    })
  )
})

describe("@beep/doc-text", () => {
  it.effect.prop(
    "round-trips document text driver schemas",
    [Arbitrary.schema(DocTextErrorReason), Arbitrary.schema(DocTextErrorOptions), Arbitrary.schema(DocTextError)],
    Effect.fnUntraced(function* ([reason, options, error]): Effect.fn.Return<void, S.SchemaError> {
      yield* roundTrip(DocTextErrorReason)(reason)
      yield* roundTrip(DocTextErrorOptions)(options)
      // A TaggedError's equivalence comes from its declared fields, so Error runtime metadata never takes part.
      yield* roundTrip(DocTextError)(error)
    }),
    { arbitrary: fcRuns(10) }
  )

  it.effect(
    "extracts text from a generated PDF text layer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const bytes = yield* makePdf(["PDF fixture text"])
      const result = yield* extractDocument({ bytes, extension: "pdf", format: "PdfTextLayer" })

      assertTrue(O.fromUndefinedOr(result.text).pipe(O.exists(Str.includes("PDF fixture text"))))
      deepStrictEqual(result.metadata, { "pdf.totalPages": "1" })
      strictEqual(result.engine, "doc-text-js")
      strictEqual(result.engineVersion, DOC_TEXT_ENGINE_VERSION)
    })
  )

  it.effect(
    "leaves the caller's PDF bytes intact after extraction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const bytes = yield* makePdf(["PDF fixture text"])
      const original = new Uint8Array(bytes)
      yield* extractDocument({ bytes, extension: "pdf", format: "PdfTextLayer" })

      // pdf.js detaches the buffer it is handed, so the engine must extract from a copy.
      strictEqual(bytes.byteLength, original.byteLength)
      deepStrictEqual(bytes, original)
    })
  )

  it.effect(
    "extracts text from a generated DOCX",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure> {
      const bytes = yield* makeDocx("DOCX fixture text")
      const result = yield* extractDocument({ bytes, extension: "docx", format: "Docx" })

      assertTrue(O.fromUndefinedOr(result.text).pipe(O.exists(Str.includes("DOCX fixture text"))))
      strictEqual(result.engine, "doc-text-js")
      strictEqual(result.engineVersion, DOC_TEXT_ENGINE_VERSION)
    })
  )

  it.effect(
    "refuses unsupported formats",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const error = yield* refuseDocument({
        bytes: new TextEncoder().encode("text"),
        extension: "txt",
        format: "PlainText"
      })

      strictEqual(error.reason, "UnsupportedFileFormat")
    })
  )

  it.effect(
    "maps corrupt document bytes to an extraction failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const error = yield* refuseDocument({
        bytes: new Uint8Array([0, 1, 2, 3]),
        extension: "pdf",
        format: "PdfTextLayer"
      })

      strictEqual(error.reason, "FileExtractionFailed")
    })
  )

  it.effect(
    "refuses an over-cap document before parsing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | S.SchemaError> {
      const error = yield* refuseDocument({
        bytes: new Uint8Array([0, 1]),
        extension: "pdf",
        format: "PdfTextLayer",
        maxMaterializedBytes: 1
      })

      strictEqual(error.reason, "OutputLimitExceeded")
    })
  )

  it.effect(
    "reports an explicit empty text-layer outcome when OCR would be required",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ExtractionResult | Failure> {
      const bytes = yield* makePdf([])
      const error = yield* refuseDocument({ bytes, extension: "pdf", format: "PdfTextLayer" })

      strictEqual(error.reason, "FileExtractionFailed")
      deepStrictEqual(error.details, { ocr: "disabled", outcome: "empty-text-layer" })
    })
  )
})
