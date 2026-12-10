/**
 * The write side of a table's source: the revision a row is at, and the save of one edit, answered with the stored
 * row or why not. A second contract beside the read side (`TableSource`), never a further method on it, so a screen
 * that is given no write service cannot save.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import type * as Effect from "effect/Effect"

import type { CellEdit, EditProblem, RecordKey, Revision } from "@beep/table-schema/Edit"

/**
 * Why a source did not save an edit. Nothing was written. Made and read only in memory, and generic in the row a
 * conflict carries, so a tagged enum rather than a schema union.
 *
 * @category models
 */
export type SaveRefused<Row> = Data.TaggedEnum<{
  /** The source's own check refused the value: the column and the words. */
  readonly Invalid: { readonly problem: EditProblem }
  /** Someone saved the record after the edit's revision, to another value: the record as it is now. */
  readonly ChangedMeanwhile: { readonly stored: Row; readonly revision: Revision }
  /** The person may not change this record now. */
  readonly NotAllowed: { readonly problem: EditProblem }
  /** The source did not answer. */
  readonly Unavailable: { readonly problem: EditProblem }
  /** The record is not there any more. */
  readonly Gone: { readonly row: RecordKey }
}>

interface SaveRefusedDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: SaveRefused<this["A"]>
}

/**
 * Constructors and matchers of {@link SaveRefused}.
 *
 * @category constructors
 */
export const SaveRefused = Data.taggedEnum<SaveRefusedDefinition>()

/**
 * A table's write side: the revision a row is at (what an editor opens on), and the save of one edit.
 *
 * **Details**
 *
 * A save sent at the stored revision writes the edit's `after` and answers the stored row at the next revision. Sent
 * at an older revision, an edit whose `after` equals the stored value answers the stored row and writes nothing (safe
 * to send twice); any other is `ChangedMeanwhile`. A refused save writes nothing.
 *
 * @category models
 */
export interface TableWrite<Row> {
  readonly revisionOf: (row: Row) => Revision
  readonly save: (edit: CellEdit) => Effect.Effect<Row, SaveRefused<Row>>
}
