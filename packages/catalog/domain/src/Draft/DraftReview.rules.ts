/**
 * Builds a review from the rows and matching that DraftRows has written.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"

import { ColumnsAt, MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { ColumnsText } from "../Import/values/FieldColumns.value.ts"
import { carryDecisions, itemsOfRow, review, ruleFixes } from "../Review/Review.rules.ts"
import type { DraftCompared } from "./DraftStore.port.ts"
import { choicesAt } from "./ReviewChoices.rules.ts"
import { DraftFact } from "./values/DraftFact.value.ts"
import type { DraftRead } from "./values/DraftRead.value.ts"

const byMatching = Order.mapInput(Order.Number, (entry: MatchingColumns) => entry.matching)
const readColumns = S.decodeOption(ColumnsText)

/**
 * The columns at each matching the place includes, oldest first, as the facts hold them. A matching whose text does
 * not read is left out, as `DraftRows` reads it as not made.
 */
const columnsUpTo = ({
  facts,
  written
}: {
  readonly facts: ReadonlyArray<DraftFact>
  readonly written: DraftRead
}): ColumnsAt =>
  pipe(
    A.filter(facts, DraftFact.guards.Matched),
    A.dedupeWith((a: DraftFact.Matched, b: DraftFact.Matched) => a.matching === b.matching),
    A.filterMap((fact) =>
      fact.change <= written.place.change
        ? O.match(readColumns(fact.columns), {
            onNone: () => Result.failVoid,
            onSome: (columns) =>
              Result.succeed(MatchingColumns.make({ matching: fact.matching, change: fact.change, columns }))
          })
        : Result.failVoid
    ),
    A.sort(byMatching)
  )

/** Run the shared review using the decisions and matching read for this draft. */
export const reviewDraft = (input: {
  readonly written: DraftRead
  readonly facts: ReadonlyArray<DraftFact>
  readonly compared: DraftCompared
}) => {
  const { compared, written } = input
  const { table } = compared
  const columnsAt = columnsUpTo(input)
  // A file of no columns is what the memory twin answers for an import it holds no file for (`noFile`): no column
  // to choose, so no choices, and no head built, since a staged head has one column at least.
  const choices = A.isReadonlyArrayNonEmpty(table.columns) ? choicesAt({ head: StagedHead.make(table), columnsAt }) : []
  // Each row's decision, carried as every review carries the stored ones: a lossless fix nobody took held back.
  const decisions = carryDecisions({
    table,
    choices,
    decisions: R.fromEntries(A.map(written.decisions, (row) => [row.row, row.decision] as const)),
    mode: ruleFixes,
    itemsOf: itemsOfRow
  })
  const current = review({ ...compared, choices, decisions, itemsOf: itemsOfRow })
  return { current, choices, columnsAt }
}
