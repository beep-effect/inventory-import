/**
 * The parts of a row's decision that rest on a column, and the revision each was made on: what a match takes back.
 * Its package's own: `Draft.state.ts` and the files beside this one read a decision's parts through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"

import * as DraftState from "../Draft.state.ts"

// -- The parts of a decision a match takes back, and when each was made ----------------------------------------------

/** Which of a decision's parts rest on a column: each accept and undone fix by its field, the stored answer, the keep. */
export const partsOf = (change: O.Option<DraftState.RowDecision>): ReadonlyArray<string> =>
  O.match(change, {
    onNone: () => [],
    onSome: (decision) => [
      ...A.map(decision.accepted, (field) => `accept:${field}`),
      ...A.map(decision.reverted, (field) => `undo:${field}`),
      ...StoredChoice.match(decision.stored, {
        undecided: () => [],
        keep: () => ["stored:keep"],
        replace: () => ["stored:replace"]
      }),
      ...(hasKeep(decision) ? ["twin"] : [])
    ]
  })

/** A decision with only those of its parts that rest on a column; what rests on none (left out, typed) stays. */
export const withParts: {
  (change: O.Option<DraftState.RowDecision>, stays: (part: string) => boolean): O.Option<DraftState.RowDecision>
  (stays: (part: string) => boolean): (change: O.Option<DraftState.RowDecision>) => O.Option<DraftState.RowDecision>
} = dual(
  2,
  (change: O.Option<DraftState.RowDecision>, stays: (part: string) => boolean): O.Option<DraftState.RowDecision> =>
    O.map(change, (decision) =>
      decisionOf({
        ...decision,
        accepted: A.filter(decision.accepted, (field) => stays(`accept:${field}`)),
        reverted: A.filter(decision.reverted, (field) => stays(`undo:${field}`)),
        stored: StoredChoice.match(decision.stored, {
          undecided: () => decision.stored,
          keep: () => (stays("stored:keep") ? decision.stored : StoredChoice.cases.undecided.make({})),
          replace: () => (stays("stored:replace") ? decision.stored : StoredChoice.cases.undecided.make({}))
        }),
        place:
          !hasKeep(decision) || stays("twin")
            ? decision.place
            : RowPlace.guards.leftOut(decision.place)
              ? RowPlace.cases.leftOut.make({ wasKept: false })
              : RowPlace.cases.open.make({})
      })
    )
)

/** Which parts of each row's decision the server named as not applied. */
export const partsNamed = (taken: ReadonlyArray<StaleAccept>): ((rowId: string) => (part: string) => boolean) => {
  const byRow = A.groupBy(taken, (one) => one.rowId)
  return (rowId) => {
    const named = A.flatMap(O.match(R.get(byRow, rowId), { onNone: A.empty, onSome: identity }), ({ field, kind }) => {
      const parts: Record<TakenBackKind, ReadonlyArray<string>> = {
        accept: [`accept:${field}`],
        undo: [`undo:${field}`],
        stored: ["stored:keep", "stored:replace"],
        twin: ["twin"]
      }
      return parts[kind]
    })
    return (part) => A.contains(named, part)
  }
}

/** The revision one part of a decision was made on. */
export const dateOf: {
  (side: DraftState.Side, part: string): number
  (part: string): (side: DraftState.Side) => number
} = dual(2, (side: DraftState.Side, part: string): number =>
  O.match(R.get(side.dates, part), { onNone: () => side.madeOn, onSome: identity })
)

/** The revision of each part of a decision. */
const datesIn = (side: DraftState.Side): ReadonlyArray<number> =>
  A.map(partsOf(side.decision), (part) => dateOf(side, part))

/** The earliest revision a decision rests on: that of the earliest of its parts; of the decision, where it has none. */
export const oldestOf = (side: DraftState.Side): number =>
  A.match(datesIn(side), { onEmpty: () => side.madeOn, onNonEmpty: (dates) => A.min(dates, Order.Number) })

/** The first match that came between the parts of a decision: none where all were made before it, or all after. */
export const matchWithin: {
  (draft: DraftState.Draft, side: DraftState.Side): O.Option<number>
  (side: DraftState.Side): (draft: DraftState.Draft) => O.Option<number>
} = dual(2, (draft: DraftState.Draft, side: DraftState.Side): O.Option<number> => {
  const dates = datesIn(side)
  const oldest = oldestOf(side)
  return A.match(
    A.filter(draft.matches, (match) => match > oldest && A.some(dates, (date) => date >= match)),
    { onEmpty: O.none, onNonEmpty: (matches) => O.some(A.min(matches, Order.Number)) }
  )
})

/** What is sent of a decision now: its parts from before the first match within it, or all of it where there is none. */
export const firstSent: {
  (draft: DraftState.Draft, side: DraftState.Side): DraftState.Side
  (side: DraftState.Side): (draft: DraftState.Draft) => DraftState.Side
} = dual(2, (draft: DraftState.Draft, side: DraftState.Side): DraftState.Side =>
  O.match(matchWithin(draft, side), {
    onNone: () => side,
    onSome: (match) =>
      DraftState.Side.make({ ...side, decision: withParts(side.decision, (part) => dateOf(side, part) < match) })
  })
)

/** When each part of a new decision was made: a part the earlier one had keeps its revision, a new one is of now. */
export const datesOf: {
  (earlier: O.Option<DraftState.Side>, decision: O.Option<DraftState.RowDecision>, at: number): DraftState.Side["dates"]
  (
    decision: O.Option<DraftState.RowDecision>,
    at: number
  ): (earlier: O.Option<DraftState.Side>) => DraftState.Side["dates"]
} = dual(
  3,
  (
    earlier: O.Option<DraftState.Side>,
    decision: O.Option<DraftState.RowDecision>,
    at: number
  ): DraftState.Side["dates"] =>
    O.match(earlier, {
      onNone: () => ({}),
      onSome: (side) => {
        const had = partsOf(side.decision)
        const dated = (part: string) => [part, A.contains(had, part) ? R.get(side.dates, part) : O.some(at)] as const
        return decision.pipe(partsOf, A.map(dated), R.fromEntries, R.getSomes)
      }
    })
)
