/**
 * Prepare the complete set of columns for a MatchColumn press from the model state shown to the person.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import type { Open } from "@inventory/catalog-domain/Import/Import.state"
import { sameColumn } from "@inventory/catalog-domain/Import/Rematch.rules"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText, columnRead, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"

/** Read the full set of choices from the same model state as the matching and opening. */
const choicesFor = (input: { readonly head: StagedHead; readonly state: Open; readonly columns: ColumnsText }) =>
  choicesAt({
    head: input.head,
    columnsAt: [
      MatchingColumns.make({ matching: input.state.matching, change: input.state.changes, columns: input.columns })
    ]
  })

/**
 * Draw the model's columns with the file headings and examples available on the Match step.
 *
 * @category converting
 */
export const modelColumnMapping = (input: {
  readonly state: Open
  readonly head: StagedHead
  readonly table: StagedTable
}): O.Option<ReadonlyArray<ColumnMatch>> =>
  O.map(S.decodeOption(ColumnsText)(input.state.columns), (columns) =>
    matchColumns({ table: input.table, choices: choicesFor({ ...input, columns }) })
  )

/**
 * Use the same matching for both the replacement columns and the command's stale-match check.
 *
 * @category converting
 */
export const modelColumnPick = Effect.fnUntraced(function* (input: {
  readonly importId: ImportId
  readonly state: Open
  readonly head: StagedHead
  readonly field: Field
  readonly column: O.Option<number>
}): Effect.fn.Return<MatchColumn.Command, S.SchemaError> {
  const { importId, state, head, field } = input
  const before = yield* S.decodeEffect(ColumnsText)(state.columns)
  const column = O.filter(input.column, (index) => A.some(head.columns, (column) => column.index === index))
  const current = columnRead(before, { field, columnCount: head.columns.length })
  if (sameColumn(current, column)) {
    return MatchColumn.Command.make({ importId, columns: state.columns, saw: state.matching, opening: state.confirms })
  }

  const held = choicesFor({ head, state, columns: before })
  const choices = [
    ...A.filter(held, (choice) => choice.field !== field),
    MappingChoice.make({ field, column, by: "Person", at: state.matching + 1 })
  ]
  // Heading matches can move when someone picks one of their columns. Examples are only needed when drawing the
  // result, so there is no reason to scan the file's rows while preparing the command.
  const mapping = matchColumns({ table: StagedTable.make(Struct.assign(head, { rows: [] })), choices })
  const cleared = A.flatMap(choices, (choice): ReadonlyArray<ColumnMatch> =>
    O.isNone(choice.column) ? [ColumnMatch.cases.Person.make({ field: choice.field, column: O.none() })] : []
  )
  const columns = yield* S.encodeEffect(ColumnsText)(fieldColumnsOf([...mapping, ...cleared]))
  return MatchColumn.Command.make({ importId, columns, saw: state.matching, opening: state.confirms })
})
