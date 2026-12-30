/**
 * The complete set of columns a match sends when a person picks one, worked out from the columns the import has.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"

import { choicesAt } from "../Draft/ReviewChoices.rules.ts"
import { sameColumn } from "../Import/Rematch.rules.ts"
import * as MatchColumn from "../Import/commands/MatchColumn.command.ts"
import { MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { ColumnsText, FieldColumns, columnRead, fieldColumnsOf } from "../Import/values/FieldColumns.value.ts"
import { matchColumns } from "../Review/Mapping.rules.ts"

const headTable = (head: StagedHead): StagedTable => StagedTable.make(Struct.assign(head, { rows: [] }))

/**
 * What fills each field once a field is given the picked column, every other choice in force kept.
 *
 * @category getters
 */
export const columnsPicked = (input: {
  readonly at: MatchingColumns
  readonly head: StagedHead
  readonly field: Field
  readonly column: O.Option<number>
}): FieldColumns => {
  const { at, head, field } = input
  const column = O.filter(input.column, (index) => A.some(head.columns, (column) => column.index === index))
  const current = columnRead(at.columns, { field, columnCount: head.columns.length })
  if (sameColumn(current, column)) return at.columns

  const held = choicesAt({ head, columnsAt: [at] })
  const choices = [
    ...A.filter(held, (choice) => choice.field !== field),
    MappingChoice.make({ field, column, by: "Person", at: at.matching + 1 })
  ]
  // Heading matches can move when someone picks one of their columns. Examples are only needed when drawing the
  // result, so there is no reason to scan the file's rows here.
  const mapping = matchColumns({ table: headTable(head), choices })
  const cleared = A.flatMap(choices, (choice): ReadonlyArray<ColumnMatch> =>
    O.isNone(choice.column) ? [ColumnMatch.cases.Person.make({ field: choice.field, column: O.none() })] : []
  )
  return fieldColumnsOf([...mapping, ...cleared])
}

/**
 * What fills each field of a file after every pick made on it, as an import of the file would hold it.
 *
 * **When to use**
 *
 * Use it for a file that is not shared yet, so that its columns read on the device as they will in the import.
 *
 * **Details**
 *
 * It starts from what the headings give. A pick that changes nothing adds no matching, as the import records none.
 *
 * @category getters
 */
export const columnsAfter = (input: {
  readonly head: StagedHead
  readonly picks: ReadonlyArray<Pick<MappingChoice, "field" | "column">>
}): A.NonEmptyReadonlyArray<MatchingColumns> => {
  const { head, picks } = input
  const byHeading = fieldColumnsOf(matchColumns({ table: headTable(head), choices: [] }))
  const staged = A.of(MatchingColumns.make({ matching: 0, change: 0, columns: byHeading }))
  return A.reduce(picks, staged, (held: A.NonEmptyReadonlyArray<MatchingColumns>, { field, column }) => {
    const at = A.lastNonEmpty(held)
    const columns = columnsPicked({ at, head, field, column })
    return FieldColumns.equivalence(at.columns, columns)
      ? held
      : A.append(held, MatchingColumns.make({ matching: at.matching + 1, change: 0, columns }))
  })
}

/**
 * The match that gives a field the picked column and keeps every other choice in force.
 *
 * **Details**
 *
 * The matching it is worked out from is the one it names as seen. A column the file does not have counts as none.
 * Picking the column the field already reads sends the columns unchanged, and the import records nothing.
 *
 * @category constructors
 */
export const columnPick = Effect.fnUntraced(function* (input: {
  readonly importId: MatchColumn.Command["importId"]
  readonly opening: number
  readonly at: MatchingColumns
  readonly head: StagedHead
  readonly field: Field
  readonly column: O.Option<number>
  readonly step: MatchColumn.Command["step"]
}): Effect.fn.Return<MatchColumn.Command, S.SchemaError> {
  const { importId, opening, at, step } = input
  const columns = yield* ColumnsText.encodeEffect(columnsPicked(input))
  return MatchColumn.Command.make({ importId, columns, saw: at.matching, opening, step })
})
