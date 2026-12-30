/**
 * Prepare the complete set of columns for a MatchColumn press from the model state shown to the person.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { columnPick } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import type { Open } from "@inventory/catalog-domain/Import/Import.state"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"

/** The columns with the matching they were read at, so the choices and the stale-match check name the same one. */
const atOf = ({ state, columns }: { readonly state: Open; readonly columns: ColumnsText }): MatchingColumns =>
  MatchingColumns.make({ matching: state.matching, change: state.changes, columns })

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
  O.map(ColumnsText.decodeOption(input.state.columns), (columns) =>
    matchColumns({
      table: input.table,
      choices: choicesAt({ head: input.head, columnsAt: [atOf({ state: input.state, columns })] })
    })
  )

/**
 * Use the same matching for both the replacement columns and the command's stale-match check.
 *
 * @category constructors
 */
export const modelColumnPick = Effect.fnUntraced(function* (input: {
  readonly importId: ImportId
  readonly state: Open
  readonly head: StagedHead
  readonly field: Field
  readonly column: O.Option<number>
}): Effect.fn.Return<MatchColumn.Command, S.SchemaError> {
  const { importId, state, head, field, column } = input
  const columns = yield* ColumnsText.decodeEffect(state.columns)
  const at = atOf({ state, columns })
  return yield* columnPick({ importId, opening: state.confirms, at, head, field, column, step: O.none() })
})
