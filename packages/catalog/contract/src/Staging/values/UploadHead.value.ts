/**
 * A staged file without its rows as an upload sends it, and the most notes one may carry. The one thing not to break:
 * the bound is where a head is written, not where one is read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { columnLetters } from "@beep/xlsx/XlsxAddress"

import { $I } from "../../internal/identity.ts"
import { StagedColumn } from "../../values/StagedColumn.value.ts"
import { StagedHead } from "./StagedHead.value.ts"
import { StagedNote } from "./StagedNote.value.ts"

/**
 * The most notes an upload may send with its file (`UploadHead`). A reader writes a few notes about the file and one
 * for each number format it could not show, which a workbook built to do so can have thousands of: staging keeps the
 * warnings first and says in one more how many it did not keep (`stageTable`), so a file is never refused for its
 * notes. A file staged before this bound keeps every note it has: `StagedHead` reads it without the bound.
 *
 * @category constants
 */
export const maxNotes = 1000

type HeadParts = { readonly notes: ReadonlyArray<StagedNote> }

/**
 * True when no two columns share a place and each column's letter is the one Excel gives its place: the Match step
 * offers a column by its place, so a second column at the same place could never be picked.
 */
const onePerPlace = (columns: ReadonlyArray<StagedColumn>): boolean =>
  A.dedupeWith(columns, (one, other) => one.index === other.index).length === columns.length &&
  A.every(columns, (column) => columnLetters(column.index) === column.letter)

// Columns each at their own place, with Excel's letter for it. Drawn columns are made so: one a place, its letter set.
const ColumnsOnePerPlace = S.declare(
  (input: unknown): input is ReadonlyArray<StagedColumn> => StagedColumn.Collection.is(input) && onePerPlace(input)
).pipe(
  $I.annotate("ColumnsOnePerPlace", {
    title: "One column a place",
    description: "No two columns share a place, and each column's letter is the one Excel gives its place",
    expected: "columns each at their own place, with the letter Excel gives that place",
    toCodecArbitrary: () =>
      S.link<ReadonlyArray<StagedColumn>>()(StagedHead.fields.columns, {
        decode: SchemaGetter.transform((columns: ReadonlyArray<StagedColumn>) =>
          A.map(
            A.dedupeWith(columns, (one, other) => one.index === other.index),
            (column) => StagedColumn.make(Struct.assign(column, { letter: columnLetters(column.index) }))
          )
        ),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/** True when each note names a row of the file once. */
const eachNoteNamesARowOnce = S.makeFilter(
  (head: HeadParts) => A.every(head.notes, (note) => A.dedupe(note.rows).length === note.rows.length),
  {
    title: "A row once a note",
    description: "Each note names a row of the file once",
    expected: "notes that each name a row once"
  }
)

/**
 * A staged file without its rows as an upload sends it: at most 1000 notes, each column at its own place with its
 * letter, each note naming a row once
 *
 * **Details**
 *
 * The upload checks the note limit, column positions, Excel letters and note row numbers as it writes the head.
 * Reading a stored `StagedHead` still accepts files written before these checks.
 *
 * @see {@link UploadHead.Encoded} for fields such as `fileName` and `kind`
 * @see {@link StagedHead} for the more permissive shape used during staging
 * @category models
 */
export class UploadHead extends S.Opaque<UploadHead, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedHead.fields,
    columns: StagedHead.fields.columns.pipe(S.decodeTo(ColumnsOnePerPlace)).annotateKey({
      description: "The file's columns, in order, one to 200: each at its own place, with Excel's letter for it"
    }),
    notes: S.Array(StagedNote)
      .check(S.isMaxLength(maxNotes))
      .annotateKey({ description: `What the reader did, skipped or noticed: at most ${maxNotes} notes` })
  })
    .check(eachNoteNamesARowOnce)
    .pipe(
      $I.annotate("UploadHead", {
        description:
          "A staged file without its rows as an upload sends it: at most 1000 notes, each column at its own place with its letter, each note naming a row once"
      })
    )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace UploadHead {
  /**
   * `UploadHead` on the wire.
   *
   * @see {@link UploadHead} for the schema that checks fields such as `fileName` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly kind: "Csv" | "Xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}
