/**
 * Extraction operations and canned Tika Server answers for the Tika tests.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ArtifactLocator, SourceArtifact } from "@beep/file-processing/Artifact/Artifact"
import { ExtractFileOperation } from "@beep/file-processing/Operation/OperationSchema"
import { FileFormatFamily } from "@beep/file-processing/Strategy/Strategy"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import { PosixPath } from "@beep/schema/PosixPath"
import { UnknownValue } from "@beep/schema/Wire"
import { getSomesStruct } from "@beep/utils/Option"

interface FixtureFormat {
  readonly contentType: string
  readonly extension: string
  readonly text: string
}

const fixtureFormats = {
  Doc: { contentType: "application/msword", extension: "doc", text: "legacy word corpus text" },
  Docm: {
    contentType: "application/vnd.ms-word.document.macroenabled.12",
    extension: "docm",
    text: "macro-enabled word corpus text"
  },
  Docx: {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx",
    text: "open xml word corpus text"
  },
  Html: { contentType: "text/html", extension: "html", text: "hypertext corpus text" },
  ImageMetadata: { contentType: "image/png", extension: "png", text: "" },
  Markdown: { contentType: "text/markdown", extension: "md", text: "markdown corpus text" },
  PdfTextLayer: { contentType: "application/pdf", extension: "pdf", text: "pdf text-layer corpus text" },
  PlainText: { contentType: "text/plain", extension: "txt", text: "plain corpus text" },
  Rtf: { contentType: "application/rtf", extension: "rtf", text: "rich text corpus text" },
  Xhtml: { contentType: "application/xhtml+xml", extension: "xhtml", text: "xhtml corpus text" },
  Xls: { contentType: "application/vnd.ms-excel", extension: "xls", text: "legacy spreadsheet corpus text" },
  Xlsx: {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: "xlsx",
    text: "open xml spreadsheet corpus text"
  }
} satisfies Partial<Record<FileFormatFamily, FixtureFormat>>

/** The format families the Tika fixtures cover. */
export type TikaFixtureFormat = keyof typeof fixtureFormats

/** The plain-text answer of a stubbed `GET /version`. */
export const tikaVersionResponse = "Apache Tika 3.3.1"

/** The text, already trimmed, that a stubbed `/rmeta/text` answer yields for a fixture format. */
export const fixtureText = (format: TikaFixtureFormat): string => fixtureFormats[format].text

/**
 * The canned `PUT /rmeta/text` JSON answer for a fixture format.
 *
 * **Details**
 *
 * The answer has Apache Tika's wire shape: a JSON array of one metadata record whose text, padded with blank lines,
 * is under `X-TIKA:content`. The image answer carries metadata only.
 */
export const tikaRmetaResponse = (format: TikaFixtureFormat): Effect.Effect<string, S.SchemaError> =>
  UnknownValue.FromJson.encodeEffect([
    {
      "Content-Type": fixtureFormats[format].contentType,
      "dc:title": `${format} fixture`,
      "X-TIKA:Parsed-By": ["org.apache.tika.parser.CompositeParser", "org.apache.tika.parser.DefaultParser"],
      ...(FileFormatFamily.is.ImageMetadata(format)
        ? {}
        : { "X-TIKA:content": `\n\n  ${fixtureFormats[format].text}\n\n` })
    }
  ])

/** What an extraction fixture asks for: its format, and optionally an operation budget or no source content. */
export interface ExtractFixture {
  readonly format: TikaFixtureFormat
  readonly maxMaterializedBytes?: number
  readonly withoutContent?: boolean
}

/**
 * An extraction operation for a fixture format.
 *
 * **Details**
 *
 * The source carries its bytes in memory, so no engine needs a file on disk; `withoutContent` leaves them out to
 * reach the unreadable-source path.
 */
export const extractOperation = Effect.fnUntraced(function* (
  fixture: ExtractFixture
): Effect.fn.Return<ExtractFileOperation, S.SchemaError> {
  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const { extension } = fixtureFormats[fixture.format]
  const name = `fixture.${extension}`
  const relativePath = yield* S.decodeEffect(PosixPath)(name)
  const bytes = new TextEncoder().encode(`${fixture.format} fixture bytes`)
  const withoutContent = O.exists(O.fromUndefinedOr(fixture.withoutContent), (flag) => flag)

  return ExtractFileOperation.make({
    format: fixture.format,
    operationId,
    operationKind: "Extract",
    preference: { engine: "Tika" },
    source: SourceArtifact.make({
      digest,
      extension,
      id: artifactId,
      locator: ArtifactLocator.make({ kind: "Synthetic", value: relativePath }),
      name,
      relativePath,
      sizeBytes: S.Natural.make(bytes.length),
      ...(withoutContent ? {} : { bytes })
    }),
    ...getSomesStruct({ maxMaterializedBytes: O.fromUndefinedOr(fixture.maxMaterializedBytes) })
  })
})
