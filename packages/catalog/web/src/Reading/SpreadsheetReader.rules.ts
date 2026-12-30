/**
 * Decides what a chosen file really is from its bytes, not its name, then hands it to the CSV or workbook reader.
 * Each reader is its own lazily loaded chunk, so choosing a CSV never downloads the workbook reader.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { XlsxContainer } from "@beep/xlsx/XlsxDiagnostic"

import { FileProblem, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { maxFileBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import { Note } from "@inventory/catalog-domain/Reading/values/Note.value"
import { NoteKind } from "@inventory/catalog-domain/Reading/values/NoteKind.value"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { FileKind } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { loadChunk } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"
import { fileBytes } from "@inventory/client/File.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../internal/identity.ts"
import { pieceChars } from "./Csv.data.ts"
import type { ReaderProgress } from "./values/ReaderProgress.value.ts"

/**
 * How far a read has got: rows of the file read so far, and how many it has (`exact` once counted; an estimate from
 * how much text was read for a CSV; null while a workbook is still being opened).
 *
 * @category models
 */
export type ReadProgress = ReaderProgress.Encoded

/**
 * What the person chose, the sheet they picked in the chooser (absent the first time), and who to tell how far the
 * read has got. The upload screen reads in a worker and passes `onProgress`; tests call it without.
 *
 * @category models
 */
export interface ReadSpreadsheetInput {
  readonly file: File
  readonly sheet: O.Option<string>
  readonly onProgress: (progress: ReadProgress) => void
}

/**
 * What a chosen file is, from its bytes: CSV text, a workbook, an archive the workbook reader still has to look inside,
 * or a file refused with the sentence that says what it is instead.
 */
const Sniffed = S.TaggedUnion({
  Csv: {},
  Xlsx: {},
  Archive: {},
  Refuse: { error: FileProblem }
}).pipe($I.annotate("Sniffed", { description: "The format recognized from an uploaded file's header, or its refusal" }))
type Sniffed = typeof Sniffed.Type

const startsWith: {
  (prefix: ReadonlyArray<number>): (bytes: Uint8Array) => boolean
  (bytes: Uint8Array, prefix: ReadonlyArray<number>): boolean
} = dual(2, (bytes: Uint8Array, prefix: ReadonlyArray<number>): boolean =>
  A.every(prefix, (byte, i) => bytes[i] === byte)
)

/** True when `bytes` contain `text` as ASCII (a zip entry's name). */
const contains: {
  (text: "[Content_Types].xml"): (bytes: Uint8Array) => boolean
  (bytes: Uint8Array, text: "[Content_Types].xml"): boolean
} = dual(2, (bytes: Uint8Array, text: "[Content_Types].xml"): boolean => {
  const needle = new TextEncoder().encode(text)
  const leading = O.fromUndefinedOr(needle[0])
  if (O.isNone(leading)) return false
  const first = leading.value
  outer: for (
    let i = bytes.indexOf(first);
    i !== -1 && i <= bytes.length - needle.length;
    i = bytes.indexOf(first, i + 1)
  ) {
    for (let j = 1; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer
    return true
  }
  return false
})

const zip = [0x50, 0x4b, 0x03, 0x04]
const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const others: ReadonlyArray<readonly [ReadonlyArray<number>, string]> = [
  [[0x25, 0x50, 0x44, 0x46], "a PDF"],
  [[0x89, 0x50, 0x4e, 0x47], "a PNG image"],
  [[0xff, 0xd8, 0xff], "a JPEG image"],
  [[0x47, 0x49, 0x46, 0x38], "a GIF image"],
  [[0x50, 0x4b, 0x05, 0x06], "an empty zip archive"]
]

const refuse: {
  (what: string, how: O.Option<string>): (fileName: string) => Sniffed
  (fileName: string, what: string, how: O.Option<string>): Sniffed
} = dual(3, (fileName: string, what: string, how: O.Option<string>): Sniffed =>
  Sniffed.cases.Refuse.make({
    error: O.match(how, {
      onNone: () => fileProblem.notASpreadsheet({ fileName, is: what }),
      onSome: (todo) => fileProblem.notASpreadsheet({ fileName, is: what, todo })
    })
  })
)

/** Inspection text from the file header; it is never written back into a reviewed cell. */
const FileHeader = S.Trim.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("FileHeader", {
    description: "A file header compared without surrounding spaces or letter case"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const FileExtension = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("FileExtension", {
    description: "The file extension compared without letter case"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
const PlainTextHeading = S.Trim.check(S.isMaxLength(60)).pipe(
  $I.annotate("PlainTextHeading", {
    description: "A plain text table heading, at most sixty characters without surrounding spaces"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The file's real format from its first bytes: text to read as CSV, a file that is plainly something else, or an
 * archive (a zip file or an older Office file), which the workbook reader looks inside.
 *
 * @category converting
 */
export const sniff: {
  /**
   * Data-last. Refusing HTML saved with a spreadsheet extension.
   *
   * **Example** (Refusing HTML saved with a spreadsheet extension)
   *
   * ```ts
   * import { sniff } from "@inventory/catalog-web/Reading/SpreadsheetReader.rules"
   *
   * sniff(new TextEncoder().encode("<html><table></table></html>"))("rows.xls")._tag // => "Refuse"
   * ```
   */
  (bytes: Uint8Array): (fileName: string) => Sniffed
  /**
   * Data-first. Recognizing an archive by its ZIP header.
   *
   * **Example** (Recognizing an archive by its ZIP header)
   *
   * ```ts
   * import { sniff } from "@inventory/catalog-web/Reading/SpreadsheetReader.rules"
   *
   * sniff("rows.csv", Uint8Array.of(0x50, 0x4b, 3, 4))._tag // => "Archive"
   * ```
   */
  (fileName: string, bytes: Uint8Array): Sniffed
} = dual(2, (fileName: string, bytes: Uint8Array): Sniffed => {
  if (startsWith(bytes, zip) || startsWith(bytes, ole)) return Sniffed.cases.Archive.make({})
  for (const [magic, what] of others) if (startsWith(bytes, magic)) return refuse(fileName, what, O.none())
  const head = FileHeader.decodeOption(new TextDecoder("utf-8").decode(bytes.subarray(0, 512)))
  if (
    O.exists(
      head,
      (head) =>
        Str.startsWith("<!doctype html")(head) || Str.startsWith("<html")(head) || Str.startsWith("<table")(head)
    )
  )
    return refuse(
      fileName,
      "a web page saved with a spreadsheet name",
      O.some("Open it in Excel and save it as .xlsx or CSV UTF-8.")
    )
  if (bytes.subarray(0, 4096).includes(0)) return refuse(fileName, "a binary file", O.none())
  return Sniffed.cases.Csv.make({})
})

/** What an archive is to the person: a workbook to read, or the sentence that says what it is instead. */
const archiveKind: {
  (fileName: string, container: XlsxContainer): (bytes: Uint8Array) => Sniffed
  (bytes: Uint8Array, fileName: string, container: XlsxContainer): Sniffed
} = dual(3, (bytes: Uint8Array, fileName: string, container: XlsxContainer): Sniffed => {
  const workbook = (): Sniffed => Sniffed.cases.Xlsx.make({})
  const olderOffice = (): Sniffed => refuse(fileName, "an older Office document", O.none())
  return XlsxContainer.match(container, {
    Workbook: workbook,
    MacroWorkbook: workbook,
    BinaryWorkbook: () =>
      refuse(
        fileName,
        "an Excel binary workbook (.xlsb)",
        O.some("Open it in Excel and save it as .xlsx or CSV UTF-8.")
      ),
    OpenDocument: () =>
      refuse(
        fileName,
        "an OpenDocument spreadsheet (.ods)",
        O.some("Save it as .xlsx or CSV UTF-8 and choose it again.")
      ),
    Word: () => refuse(fileName, "a Word document", O.none()),
    // A zip whose bytes name no workbook part may still be one: its main part can have another name, which only its
    // root relationships and content types say, and the workbook reader reads them. So an Office-looking zip goes to
    // the reader, which reads it, or refuses it, and an Office file cut short (a failed download, a full disk) is
    // still said to be damaged or incomplete there.
    OtherZip: (): Sniffed =>
      contains(bytes, "[Content_Types].xml") ||
      O.exists(extensionOf(fileName), (extension) => extension === "xlsx" || extension === "xlsm")
        ? workbook()
        : refuse(fileName, "a zip archive", O.none()),
    Encrypted: (): Sniffed => Sniffed.cases.Refuse.make({ error: fileProblem.protectedWorkbook({ fileName }) }),
    LegacyXls: (): Sniffed => Sniffed.cases.Refuse.make({ error: fileProblem.oldExcel({ fileName }) }),
    OtherOle: olderOffice,
    NotAnArchive: olderOffice
  })
})

/**
 * The reader a sniffed file goes to, or the problem that says why it goes to none. Every case is named: a new kind
 * of file is a compile error here, never a file read by the wrong reader.
 */
const formatOf: {
  (fileName: string): (sniffed: Sniffed) => Effect.Effect<FileKind, FileProblem>
  (sniffed: Sniffed, fileName: string): Effect.Effect<FileKind, FileProblem>
} = dual(2, (sniffed: Sniffed, fileName: string): Effect.Effect<FileKind, FileProblem> =>
  Sniffed.match(sniffed, {
    Csv: (): Effect.Effect<FileKind, FileProblem> => Effect.succeed(FileKind.Enum.Csv),
    Xlsx: (): Effect.Effect<FileKind, FileProblem> => Effect.succeed(FileKind.Enum.Xlsx),
    // Still an archive after the workbook reader looked inside: it could not tell what it is.
    Archive: () => Effect.fail(fileProblem.Unreadable({ fileName, why: ": it looks damaged or incomplete" })),
    Refuse: ({ error }) => Effect.fail(error)
  })
)

const extensionOf = (fileName: string): O.Option<string> =>
  O.flatMap(O.fromNullOr(/\.([^.]+)$/.exec(fileName)), (parts) =>
    O.flatMap(O.fromUndefinedOr(parts[1]), FileExtension.decodeOption)
  )

// The reader's notes that name rows short of the heading or past it.
const isRaggedNote = NoteKind.pick(["ShortRows", "ExtraCells"]).is

/**
 * Whether text read as CSV holds a table: at least two columns, headings short enough to be names, and most rows
 * with as many cells as the heading row. A letter with commas in it has none of these.
 */
const looksLikeTable = (table: SpreadsheetTable): boolean => {
  const width = table.columns.length
  if (A.isReadonlyArrayEmpty(table.rows) || width < 2) return false
  if (A.some(table.columns, (column) => O.isNone(PlainTextHeading.decodeOption(column.label)))) return false
  // Rows come padded to the heading's width; the reader's notes name the ones that were short or too long.
  const ragged = A.dedupe(A.flatMap(table.notes, (note) => (isRaggedNote(note.kind) ? note.rows : [])))
  return (table.rows.length - ragged.length) * 2 > table.rows.length
}

class FileMetadata extends S.Opaque<FileMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.annotateKey({ description: "The filename provided by the browser" }),
    size: S.Finite.check(S.isGreaterThan(0)).pipe(
      S.decodeTo(S.ByteSize, SchemaTransformation.byteSizeFromNumber),
      S.annotateKey({ description: "The size provided by the browser in bytes" })
    )
  }).pipe(
    $I.annotate("FileMetadata", {
      description: "Native file metadata used to admit a spreadsheet before reading its body"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

/** A note when the file's extension is not one of the format its bytes hold, saying what it was read as. */
const extensionNotes = ({
  extension,
  format
}: {
  readonly extension: O.Option<string>
  readonly format: FileKind
}): Array<Note> => {
  const fits = O.exists(extension, (extension) =>
    FileKind.match(format, {
      Csv: () => extension === "csv" || extension === "txt",
      Xlsx: () => extension === "xlsx" || extension === "xlsm"
    })
  )
  if (fits) return []
  const holds = FileKind.match(format, { Csv: () => "CSV text", Xlsx: () => "an Excel workbook" })
  const readAs = FileKind.match(format, { Csv: () => "CSV", Xlsx: () => ".xlsx" })
  return [
    Note.make({
      kind: "WrongExtension",
      level: "Warning",
      message: O.match(extension, {
        onNone: () => `The file is named "." but holds ${holds}; it was read as ${readAs}.`,
        onSome: (extension) => `The file is named ".${extension}" but holds ${holds}; it was read as ${readAs}.`
      }),
      rows: []
    })
  ]
}

/**
 * A .txt is read as CSV only when it holds a table: short column names over rows of as many cells. Notes or a letter
 * saved as text (its commas make ragged "rows") are said to be what they are, instead of a Match screen with nothing
 * matched.
 */
const textAsTable = ({
  extension,
  table,
  fileName
}: {
  readonly extension: O.Option<string>
  readonly table: SpreadsheetTable
  readonly fileName: string
}): Effect.Effect<SpreadsheetTable, FileProblem> =>
  O.contains(extension, "txt") && !looksLikeTable(table)
    ? Effect.fail(fileProblem.notASpreadsheet({ fileName, is: "plain text, not a table of rows under column names" }))
    : Effect.succeed(table)

/**
 * Reads a chosen .csv or .xlsx into one table the rest of the app imports from. Fails with a `FileProblem` that
 * says what is wrong with the file and what to do (in a `RefusedFile` once a workbook's sheets are listed), `FileMoved`
 * when the file changed on disk after it was chosen, or `ChunkNotLoaded` when the reader for its format could not be
 * fetched (a newer version is out). Format comes from the bytes; a misleading extension gets a Note.
 *
 * @category programs
 */
export const readSpreadsheet = Effect.fn("Spreadsheet.read")(function* (
  input: ReadSpreadsheetInput
): Effect.fn.Return<SpreadsheetTable, FileProblem | RefusedFile | FileMoved | ChunkNotLoaded> {
  const { file } = input
  const metadata = { name: file.name, size: file.size }
  const { name: fileName, size } = yield* FileMetadata.decodeEffect(metadata).pipe(
    // A browser's File has a name and a whole count of bytes: only an empty one is refused, and is the file's problem.
    Effect.catchTag("SchemaError", () =>
      metadata.size === 0
        ? Effect.fail(fileProblem.emptyFile({ fileName: metadata.name }))
        : Effect.die(Invariant.make({ message: "The browser's file name and size did not read" }))
    )
  )
  if (ByteSize.isGreaterThan(size, ByteSize.bytes(maxFileBytes.csv))) {
    return yield* Effect.fail(
      fileProblem.tooManyBytes({
        fileName,
        bytes: ByteSize.toNumberUnsafe(size),
        limitBytes: maxFileBytes.csv,
        what: "files"
      })
    )
  }
  const buffer = yield* fileBytes(file)
  const bytes = new Uint8Array(buffer)
  const first = sniff(fileName, bytes)
  // An archive is looked inside by the workbook reader, which is fetched only now: a CSV never downloads it.
  const sniffed = Sniffed.guards.Archive(first)
    ? archiveKind(bytes, fileName, (yield* loadChunk(() => import("./Xlsx.rules.ts"))).containerOf(bytes))
    : first
  const format = yield* formatOf(sniffed, fileName)
  const limit = FileKind.match(format, { Csv: () => maxFileBytes.csv, Xlsx: () => maxFileBytes.xlsx })
  if (ByteSize.isGreaterThan(size, ByteSize.bytes(limit))) {
    const what = FileKind.match(format, { Csv: () => "CSV files", Xlsx: () => "workbooks" })
    return yield* Effect.fail(
      fileProblem.tooManyBytes({ fileName, bytes: ByteSize.toNumberUnsafe(size), limitBytes: limit, what })
    )
  }
  const extension = extensionOf(fileName)
  const notes = extensionNotes({ extension, format })
  const { onProgress } = input
  if (FileKind.is.Csv(format)) {
    const { readCsv } = yield* loadChunk(() => import("./Csv.rules.ts"))
    const table = yield* readCsv({ fileName, bytes, notes, onProgress, pieceChars })
    return yield* textAsTable({ extension, table, fileName })
  }
  // Opening a workbook is one step with nothing to count until it is done.
  onProgress({ rowsRead: 0, rowsAbout: null, exact: false })
  const { readXlsx } = yield* loadChunk(() => import("./Xlsx.rules.ts"))
  return yield* readXlsx({ fileName, bytes, notes, sheet: input.sheet, onProgress })
})
