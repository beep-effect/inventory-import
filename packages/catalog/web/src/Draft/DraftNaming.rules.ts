/**
 * The decisions a draft names to the person: those it could not keep, and those somebody decided since.
 * Its package's own: the draft's atoms and the files beside this one name decisions through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { hasDecision, sameDecision } from "./Draft.rules.ts"
import { noRows } from "./DraftHolds.data.ts"
import { changesOf } from "./DraftHolds.rules.ts"
import { Named } from "./values/Named.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import type { Waiting } from "./values/Waiting.value.ts"

/**
 * One decision of one row.
 *
 * @category models
 */
export type OfRow = readonly [rowId: string, decision: O.Option<RowDecision>]

/**
 * Decisions as they are named: one of each row, what else there was of it beside, each once; and theirs.
 *
 * @category combinators
 */
export const naming: {
  (decisions: ReadonlyArray<OfRow>, theirs: RowChanges): Named
  (theirs: RowChanges): (decisions: ReadonlyArray<OfRow>) => Named
} = dual(2, (decisions: ReadonlyArray<OfRow>, theirs: RowChanges): Named => {
  const rows: Record<string, O.Option<RowDecision>> = {}
  const beside: Record<string, ReadonlyArray<O.Option<RowDecision>>> = {}
  for (const [rowId, decision] of decisions) {
    const first = R.get(rows, rowId)
    const others = O.match(R.get(beside, rowId), { onNone: A.empty, onSome: identity })
    if (O.isNone(first)) rows[rowId] = decision
    else if (!hasDecision([first.value, ...others], decision)) beside[rowId] = [...others, decision]
  }
  return Named.make({ rows, beside, theirs: R.filter(theirs, (_decision, rowId) => R.has(rows, rowId)) })
})

/**
 * The decisions named, one by one: each row's first before what else there was of it.
 *
 * @category getters
 */
export const eachNamed = (named: Named): ReadonlyArray<OfRow> => [
  ...R.toEntries(named.rows),
  ...A.flatMap(R.toEntries(named.beside), ([rowId, others]) => A.map(others, (one): OfRow => [rowId, one]))
]

/**
 * A naming as the import stands: the decisions it does not hold (what it holds was taken), and what it holds instead.
 *
 * @category combinators
 */
export const againstImport: {
  (named: Named, decisions: SavedDecisions): O.Option<Named>
  (decisions: SavedDecisions): (named: Named) => O.Option<Named>
} = dual(2, (named: Named, decisions: SavedDecisions): O.Option<Named> => {
  const left = naming(
    A.filter(eachNamed(named), ([rowId, decision]) => !sameDecision(R.get(decisions, rowId), decision)),
    R.map(named.theirs, (_then, rowId) => R.get(decisions, rowId))
  )
  return R.isEmptyReadonlyRecord(left.rows) ? O.none() : O.some(left)
})

/**
 * The decisions of a naming the import already holds: the rest of `againstImport`.
 *
 * @category converting
 */
export const saidByImport: {
  (named: Named, decisions: SavedDecisions): O.Option<Named>
  (decisions: SavedDecisions): (named: Named) => O.Option<Named>
} = dual(2, (named: Named, decisions: SavedDecisions): O.Option<Named> => {
  const said = naming(
    A.filter(eachNamed(named), ([rowId, decision]) => sameDecision(R.get(decisions, rowId), decision)),
    noRows
  )
  return R.isEmptyReadonlyRecord(said.rows) ? O.none() : O.some(said)
})

/**
 * Several namings of which there may be none, as one.
 *
 * @category converting
 */
export const joined = (several: ReadonlyArray<O.Option<Named>>): O.Option<Named> => {
  const some = A.getSomes(several)
  return A.isReadonlyArrayNonEmpty(some) ? O.some(eachOnce(some)) : O.none()
}

/**
 * What was left over so far, with more of it.
 *
 * @category combinators
 */
export const leaving: {
  (draft: State, more: O.Option<Named>): O.Option<Named>
  (more: O.Option<Named>): (draft: State) => O.Option<Named>
} = dual(2, (draft: State, more: O.Option<Named>): O.Option<Named> => {
  const several = A.getSomes([draft.leftOver, more])
  return A.isReadonlyArrayNonEmpty(several) ? O.some(eachOnce(several)) : O.none()
})

/**
 * Several namings as one: each decision of each row once.
 *
 * **Example** (Combining two tabs that name the same decision)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import * as O from "effect/Option"
 * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
 * import { eachOnce } from "@inventory/catalog-web/Draft/DraftNaming.rules"
 *
 * const named = Named.make({ rows: { "row-12": O.some(decisionFromFlags({ out: true })) }, beside: {}, theirs: {} })
 * const merged = eachOnce([named, named])
 * R.keys(merged.rows)
 * // => ["row-12"]
 * R.keys(merged.beside)
 * // => []
 * ```
 *
 * @category converting
 */
export const eachOnce = (several: ReadonlyArray<Named>): Named =>
  naming(
    A.flatMap(several, eachNamed),
    A.reduce(several, noRows, (all, one) => ({ ...all, ...one.theirs }))
  )

/**
 * Every decision of the person's in what a browser kept, to be named: waiting, a side of a line with what the server
 * held beside it, or left over by an import that was closed.
 *
 * **Details**
 *
 * If an import was closed, its saved leftover decisions are returned directly, including rows the person left out.
 *
 * @category getters
 */
export const decisionsIn = (kept: Waiting): Named =>
  O.match(kept.leftOver, {
    onSome: identity,
    onNone: () =>
      naming(
        [
          ...R.toEntries(changesOf(kept.rows)),
          ...A.flatMap(R.toEntries(kept.lines), ([rowId, line]) =>
            A.map(line.sides, (side): OfRow => [rowId, side.decision])
          )
        ],
        R.filterMap(
          kept.lines,
          Filter.fromPredicateOption((line) => line.theirs)
        )
      )
  })
