/**
 * What the upload screen and its reader worker say to each other. Requests cross in the schema's encoded form and
 * are decoded by the worker. Heads and chunks are likewise encoded before the clone and decoded by the page.
 * Both sides are built together; native File values cross through the browser's structured-clone API.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import type { FileMoved } from "@inventory/client/File.browser"

// What a generated file is drawn from: its name and its text. A browser file has no schema of its own to draw one.
class DrawnFile extends S.Opaque<DrawnFile, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.NonEmptyString, text: S.String }).annotate({
    description: "A file a test generates: its name and its text"
  })
) {}

// A browser file, passed as it is: the structured clone copies it, and the worker reads it. Only what is generated
// for it is said here, so it is refused in the same words as before.
export const BrowserFile = S.instanceOf(File, {
  toCodecArbitrary: () =>
    S.link<File>()(DrawnFile, {
      decode: SchemaGetter.transform((drawn: DrawnFile) => new File([drawn.text], drawn.name)),
      encode: SchemaGetter.forbiddenEncoding
    })
})

export type BrowserFile = typeof BrowserFile.Type
export declare namespace BrowserFile {
  export type Encoded = File
}

/** What the page asks the reader: one file, and the sheet the person chose (null the first time). */
export class ReadRequest extends S.Opaque<ReadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    file: BrowserFile.annotateKey({ description: "The browser file chosen by the person" }),
    sheet: S.OptionFromNullOr(S.String).annotateKey({
      description: "Chosen sheet, or null on the wire for the first read"
    })
  }).annotate({ description: "A file and sheet crossing to the reader worker" })
) {}
export declare namespace ReadRequest {
  export interface Encoded {
    readonly file: File
    readonly sheet: string | null
  }
}

/** A workbook behind the upload, decoded once from the worker's nullable metadata. */
export class WorkbookDetails extends S.Opaque<WorkbookDetails, { readonly brand: unique symbol }>()(
  S.Struct({
    sheets: S.Array(SheetSummary).annotateKey({ description: "Sheets listed by the reader" }),
    chosen: SheetChoice.annotateKey({ description: "Which sheet was read and why" }).pipe(S.Opaque<SheetChoice>())
  }).annotate({ description: "The sheets in an uploaded workbook and the sheet the reader chose" })
) {}
export declare namespace WorkbookDetails {
  export interface Encoded {
    readonly sheets: ReadonlyArray<SheetSummary.Encoded>
    readonly chosen: SheetChoice.Encoded
  }
}

export const ReaderWorkbook = WorkbookDetails.pipe(S.OptionFromNullOr).annotate({
  description: "Workbook metadata, or null on the worker wire for a CSV"
})
export type ReaderWorkbook = typeof ReaderWorkbook.Type
export declare namespace ReaderWorkbook {
  export type Encoded = WorkbookDetails.Encoded | null
}

/** Canonical progress at worker receipt; the worker wire uses null while the total is unknown. */
export class ReaderProgress extends S.Opaque<ReaderProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    rowsRead: S.Int.annotateKey({ description: "Rows read, including the heading" }),
    rowsAbout: S.OptionFromNullOr(S.Int).annotateKey({
      description: "Estimated or counted rows, unknown while opening a workbook"
    }),
    exact: S.Boolean.annotateKey({ description: "The total was counted rather than estimated" })
  }).annotate({ description: "Progress decoded from the reader worker" })
) {}
export declare namespace ReaderProgress {
  export interface Encoded {
    readonly rowsRead: number
    readonly rowsAbout: number | null
    readonly exact: boolean
  }
}

/** A staged head as the copy between threads carries it: `sheet` as its name, or null for a CSV. */
export type PlainHead = StagedHead.Encoded

/**
 * A failure of the reader as it crosses to the page: every reason of its cause, each failure and defect with its stack
 * (`S.Defect({ includeStack: true })`: both ends are ours, and it never leaves the page). The page writes it to the log
 * as one record; it is never shown.
 */
export const ReaderCause = S.toCodecJson(
  S.Cause(S.Defect({ includeStack: true }), S.Defect({ includeStack: true }))
).annotate({ description: "A failure of the reader worker, every reason with its stack, for the page's log" })
/** A failure of the reader, decoded: a `Cause` whose failures and defects are `Error`s with their stacks. */
export type ReaderCause = typeof ReaderCause.Type
/** `ReaderCause` as it crosses between threads: JSON. */
export declare namespace ReaderCause {
  export type Encoded = S.Json
}

/**
 * What the reader tells the page, in this order: `Progress` any number of times, then either `Refused` (the file
 * cannot be staged), `Moved` (the file changed on disk after it was chosen), `Outdated` (a chunk of the reader's code
 * did not load: a newer version is out), `Crashed` (the reader itself failed), or `Head`, every `Chunk` in order, and
 * `Done`.
 */
export type ReadMessage = Data.TaggedEnum<{
  readonly Progress: ReaderProgress.Encoded
  readonly Head: {
    /** The head as plain fields: an `Option` does not survive the copy between threads, so the sheet is its name or null. */
    readonly head: PlainHead
    /** Rows in each chunk that follows, in order: what the server is told to expect. */
    readonly chunkSizes: ReadonlyArray<number>
    /** Every sheet of a workbook and the one that was read, so the person can pick another; null for a CSV. */
    readonly workbook: ReaderWorkbook.Encoded
  }
  /** The rows in the form the wire carries them: a cell's `shown` is an `Option`, which does not survive the copy. */
  readonly Chunk: { readonly seq: number; readonly rows: StagedRows.Encoded }
  readonly Done: {}
  /** The file's problem as its plain fields: a class does not survive the copy between threads. */
  readonly Refused: { readonly problem: Pick<FileProblem, "kind" | "fileName" | "problem" | "todo"> }
  /** The chosen file could not be read any more, in its schema's encoded form. */
  readonly Moved: { readonly error: FileMoved.Encoded }
  /** A chunk of the reader's code did not load, in its schema's encoded form. */
  readonly Outdated: { readonly error: ChunkNotLoaded.Encoded }
  /** The reader itself failed: `message` for the person, `cause` (`ReaderCause`'s encoded form) for the log. */
  readonly Crashed: { readonly message: string; readonly cause: S.Json }
}>

/**
 * The messages' constructors, matcher (`ReadMessage.$match`) and guards. The reader builds each message with its
 * constructor; what crosses the threads is a structured clone of its fields, which `$match` reads as it reads the value.
 */
export const ReadMessage = Data.taggedEnum<ReadMessage>()

/**
 * The reader's last word: the file is read (`Done`), cannot be staged (`Refused`), moved on disk (`Moved`), the
 * reader's code did not load (`Outdated`), or the reader failed (`Crashed`).
 */
export const isLast = (message: ReadMessage): boolean =>
  ReadMessage.$match(message, {
    Progress: () => false,
    Head: () => false,
    Chunk: () => false,
    Done: () => true,
    Refused: () => true,
    Moved: () => true,
    Outdated: () => true,
    Crashed: () => true
  })

/** The staged rows copied between the worker and the page. */
export const StagedRows = S.Array(StagedRow).annotate({ description: "One chunk of staged rows on the reader wire" })
export type StagedRows = typeof StagedRows.Type
export declare namespace StagedRows {
  export type Encoded = ReadonlyArray<StagedRow.Encoded>
}
