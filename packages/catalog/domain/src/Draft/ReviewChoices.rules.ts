/**
 * The column choices a person made on one import, read back from what its events record: the columns at each matching
 * (`ColumnsAt`) against what the staged file's headings give. The events record which column fills each field, never
 * how it was settled, so a field reads as a person's choice exactly when its column is not the one its heading would
 * give it, and a pick of the heading's own column is no choice. What `review` is asked with, on the screen and in
 * `ImportReview`, without any second record of the choices.
 *
 * **Details**
 *
 * The one thing not to break: `review` given these choices reads every field from the column the last matching names,
 * so the columns the review reads are the columns the import's events say.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

import { columnsOf, sameColumn } from "../Import/Rematch.rules.ts"
import type { ColumnsAt, MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { FieldColumn, columnRead } from "../Import/values/FieldColumns.value.ts"

const byMatching = Order.mapInput(Order.Number, (entry: MatchingColumns) => entry.matching)

/** The column a field reads at one matching, in a file of `columnCount` columns. */
const readIn: {
  (at: { readonly field: Field; readonly columnCount: number }): (entry: MatchingColumns) => O.Option<number>
  (entry: MatchingColumns, at: { readonly field: Field; readonly columnCount: number }): O.Option<number>
} = dual(2, (entry: MatchingColumns, at: { readonly field: Field; readonly columnCount: number }): O.Option<number> =>
  columnRead(entry.columns, at)
)

/**
 * Read the choices that were in force at the given matching.
 *
 * **Details**
 *
 * `choicesAt({ head, columnsAt })`
 * [{ field: "uom", column: O.some(5), by: "person", at: 1 }]
 *
 * The choices of the last matching: each field its heading would not give its column is a person's choice of that
 * column, and a field set to none on purpose is a choice of none. A field's heading is read with every other choice
 * in place, as `review` reads it, so a field moved off its heading's column because a person gave that column to
 * another field is no choice of its own. `at` is the first matching from which the field has read that column
 * without a break.
 *
 * **Gotchas**
 *
 * A pick of the column a field's heading already gives records nothing, so it reads as matched by its heading, where
 * the draft's stored choices of today name it a person's. A column past the file's last reads as none, on purpose. A
 * field left unmatched where its heading would give it a column reads as a choice of none, so `review` reads none, as
 * the events say; a field unmatched with no heading to give it one is no choice.
 *
 * **Example** (Recover the manual choice from the matching history)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 * import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
 * import { columnsAtOf } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
 *
 * const head = StagedHead.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [
 *     StagedColumn.make({ index: 0, letter: "A", label: "unit_cost" }),
 *     StagedColumn.make({ index: 1, letter: "B", label: "List price" })
 *   ]
 * })
 * const initialColumns = { ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 0 }) }
 * const laterColumns = { ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 1 }) }
 * const staged = ImportStaged.Event.make({
 *   organizationId: "org-1", fileName: "bolts.csv", rows: 2, by: "ana",
 *   columns: Effect.runSync(S.encodeEffect(ColumnsText)(initialColumns))
 * })
 * const matched = ColumnMatched.Event.make({
 *   change: 4, matching: 1, by: "ana",
 *   columns: Effect.runSync(S.encodeEffect(ColumnsText)(laterColumns))
 * })
 * const columnsAt = Effect.runSync(columnsAtOf([staged, matched]))
 * const choices = choicesAt({ head, columnsAt })
 *
 * A.map(choices, ({ field, column, at, by }) => [field, O.getOrNull(column), at, by])
 * // => [["unitCost", 1, 1, "Person"]]
 * ```
 *
 * @category getters
 */
export const choicesAt = (input: {
  readonly head: StagedHead
  readonly columnsAt: ColumnsAt
}): ReadonlyArray<MappingChoice> => {
  const matchings = A.sort(input.columnsAt, byMatching)
  const last = A.last(matchings)
  if (O.isNone(last)) return []
  const columnCount = input.head.columns.length
  const now = last.value
  // The first matching from which `field` has read `column`, without a break up to the last.
  const since: {
    (column: O.Option<number>): (field: Field) => number
    (field: Field, column: O.Option<number>): number
  } = dual(
    2,
    (field: Field, column: O.Option<number>): number =>
      A.reduceRight(matchings, { at: now.matching, open: true }, (sofar, entry) =>
        sofar.open && sameColumn(readIn(entry, { field, columnCount }), column)
          ? { at: entry.matching, open: true }
          : { at: sofar.at, open: false }
      ).at
  )
  const choiceOf: {
    (column: O.Option<number>): (field: Field) => MappingChoice
    (field: Field, column: O.Option<number>): MappingChoice
  } = dual(2, (field: Field, column: O.Option<number>): MappingChoice =>
    MappingChoice.make({ field, column, by: "Person", at: since(field, column) })
  )
  // Every field that reads a column, as a choice of it; every field set to none, or past the file, as a choice of none.
  const candidates = A.filterMap(fields, (field) =>
    FieldColumn.match(now.columns[field], {
      Column: () => Result.succeed(choiceOf(field, readIn(now, { field, columnCount }))),
      NoneOnPurpose: () => Result.succeed(choiceOf(field, O.none())),
      NotMatched: () => Result.failVoid
    })
  )
  // The column a field's heading gives it, the other choices in place.
  const headingGives = (field: Field): O.Option<number> =>
    columnsOf({ head: input.head, choices: A.filter(candidates, (other) => other.field !== field) })(field)
  // A field's column is its heading's: no choice of its own.
  const byHeading = (choice: MappingChoice): boolean =>
    O.isSome(choice.column) && sameColumn(headingGives(choice.field), choice.column)
  // A field the last matching left unmatched where its heading would give it a column: a choice of none, or `review`
  // would read the heading's column where the import's events say none.
  const unmatchedOverHeading = A.filterMap(fields, (field) =>
    FieldColumn.match(now.columns[field], {
      Column: () => Result.failVoid,
      NoneOnPurpose: () => Result.failVoid,
      NotMatched: () => (O.isSome(headingGives(field)) ? Result.succeed(choiceOf(field, O.none())) : Result.failVoid)
    })
  )
  return [...A.filter(candidates, (choice) => !byHeading(choice)), ...unmatchedOverHeading]
}
