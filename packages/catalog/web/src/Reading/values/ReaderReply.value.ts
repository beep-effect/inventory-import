/**
 * The encoded messages a reader worker can send across structured clone.
 *
 * @packageDocumentation
 */

import type * as Data from "effect/Data"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { FileMoved } from "@inventory/client/File.browser"

import { $I } from "../../internal/identity.ts"
import type { ReaderProgress } from "./ReaderProgress.value.ts"
import { StagedRows } from "./StagedRows.value.ts"
import { ReaderWorkbook } from "./WorkbookDetails.value.ts"

/**
 * A reader worker reply as copied between browser threads
 *
 * **Details**
 *
 * The page decodes {@link StagedHead} and each chunk of {@link StagedRows} before staging.
 *
 * @see {@link ReaderReply.Encoded} for the progress, header, chunk and other reply cases
 * @category models
 */
export const ReaderReply = S.Union([
  S.TaggedStruct("Progress", {
    rowsRead: S.Natural,
    rowsAbout: S.NullOr(S.Natural),
    exact: S.Boolean
  }).check(
    S.makeFilter((value) => !value.exact || (P.isNotNull(value.rowsAbout) && value.rowsRead <= value.rowsAbout))
  ),
  S.TaggedStruct("Head", {
    head: S.toEncoded(StagedHead),
    chunkSizes: S.Array(S.Natural),
    workbook: S.toEncoded(ReaderWorkbook)
  }),
  S.TaggedStruct("Chunk", { seq: S.Natural, rows: S.toEncoded(StagedRows) }),
  S.TaggedStruct("Done", {}),
  S.TaggedStruct("Refused", {
    problem: S.Struct(FileProblem.fields).mapFields(({ kind, fileName, problem, todo }) => ({
      kind,
      fileName,
      problem,
      todo
    })),
    sheets: SheetSummary.pipe(S.toEncoded, S.Array, S.optionalKey)
  }),
  S.TaggedStruct("Moved", { error: S.toEncoded(FileMoved) }),
  S.TaggedStruct("Outdated", { error: S.toEncoded(ChunkNotLoaded) }),
  S.TaggedStruct("Crashed", { message: S.String, cause: S.Json })
]).pipe(
  $I.annotate("ReaderReply", { description: "A reader worker reply as copied between browser threads" }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    hasProgressTag: S.is(S.TaggedStruct("Progress", {}))
  }))
)

export type ReaderReply = typeof ReaderReply.Type
export declare namespace ReaderReply {
  /**
   * The reader's messages as plain values for copying between the worker and the page.
   *
   * @see {@link ReaderReply} for the schema that checks the progress, header, chunk and other reply cases
   * @category models
   */
  export type Encoded = Data.TaggedEnum<{
    readonly Progress: ReaderProgress.Encoded
    readonly Head: {
      /** The head as plain fields: an `Option` does not survive the copy between threads, so the sheet is its name or null. */
      readonly head: StagedHead.Encoded
      /** Rows in each chunk that follows, in order: what the server is told to expect. */
      readonly chunkSizes: ReadonlyArray<number>
      /** Every sheet of a workbook and the one that was read, so the person can pick another; null for a CSV. */
      readonly workbook: ReaderWorkbook.Encoded
    }
    /** The rows in the form the wire carries them: a cell's `shown` is an `Option`, which does not survive the copy. */
    readonly Chunk: { readonly seq: number; readonly rows: StagedRows.Encoded }
    readonly Done: {}
    readonly Refused: {
      /** The file's problem as its plain fields: a class does not survive the copy between threads. */
      readonly problem: Pick<FileProblem, "kind" | "fileName" | "problem" | "todo">
      /** Every sheet of the refused workbook, so the person can pick another; absent when they are not known. */
      readonly sheets?: ReadonlyArray<SheetSummary.Encoded>
    }
    /** The chosen file could not be read any more, in its schema's encoded form. */
    readonly Moved: { readonly error: FileMoved.Encoded }
    /** A chunk of the reader's code did not load, in its schema's encoded form. */
    readonly Outdated: { readonly error: ChunkNotLoaded.Encoded }
    /** The reader itself failed: `message` for the person, `cause` (`ReaderCause`'s encoded form) for the log. */
    readonly Crashed: { readonly message: string; readonly cause: S.Json }
  }>
}
