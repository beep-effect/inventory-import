/**
 * Pure rules for the catalog review draft, its decisions and the ordered work from one transition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import type { Sides } from "./values/Side.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"
import { Stray } from "./values/Stray.value.ts"

/** The rows that are out. */
export const flying = (draft: State): Sides =>
  O.match(draft.flight, { onNone: () => ({}), onSome: (flight) => flight.rows })

/** The rows an answer said the server holds, over the picture held. */
export const landedRows = (draft: State): RowChanges =>
  O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.rows })

/** The revision of the picture held, or 0 before one is. */
export const heldAt = (draft: State): number =>
  O.match(draft.held, { onNone: () => 0, onSome: (held) => held.revision })

/** The decisions of the picture held. */
export const heldDecisions = (draft: State): SavedDecisions =>
  O.match(draft.held, { onNone: (): SavedDecisions => ({}), onSome: (held) => held.decisions })

/** The decisions the server is known to hold: the picture held, with what answers have said since over it. */
export const known = (draft: State): SavedDecisions => over(heldDecisions(draft), landedRows(draft))

/** A draft with nothing to do about it. */
export const only = (draft: State): Stepped => Stepped.make({ state: draft }, { disableChecks: true })

/** Two answers in a row: what the first did, then what the second does to its draft. */
export const thenStep: {
  (first: Stepped, next: (draft: State) => Stepped): Stepped
  (next: (draft: State) => Stepped): (first: Stepped) => Stepped
} = dual(2, (first: Stepped, next: (draft: State) => Stepped): Stepped => {
  const second = next(first.state)
  return Stepped.make({ state: second.state, intents: [...first.intents, ...second.intents] }, { disableChecks: true })
})

// -- Decisions -------------------------------------------------------------------------------------------------------

/** The decisions with the person's changes over them: a decision set, or the row's decision gone. */
export const over: {
  (changes: RowChanges): (decisions: SavedDecisions) => SavedDecisions
  (decisions: SavedDecisions, changes: RowChanges): SavedDecisions
} = dual(2, (decisions: SavedDecisions, changes: RowChanges): SavedDecisions =>
  // A changed row keeps its place, a row taken back leaves it, and a newly decided row comes after the rest.
  R.union(
    R.getSomes(
      R.map(decisions, (decision, rowId) =>
        O.match(R.get(changes, rowId), { onNone: () => O.some(decision), onSome: (change) => change })
      )
    ),
    R.getSomes(changes),
    (changed) => changed
  )
)

/** The changes as the server takes them: the rows to save and the rows whose decision was taken back. */
export const deltaOf = (changes: RowChanges): DecisionDelta =>
  // The screen's own rows, as they are: their keys are checked as the save is encoded, as before.
  DecisionDelta.make({ set: R.getSomes(changes), clear: R.keys(R.filter(changes, O.isNone)) }, { disableChecks: true })

/**
 * What an action changed, from the decisions the screen showed before it and after it: the rows whose decision is
 * another, and the rows that have none any more. Both are the screen's own; neither is the server's picture.
 *
 * @example changesBetween({ before: { a: kept }, after: { b: out } }) // { a: none, b: some(out) }
 */
export const changesBetween = (pair: { readonly before: SavedDecisions; readonly after: SavedDecisions }): RowChanges =>
  // The two halves name different rows: the rows decided otherwise first, then the rows with no decision any more.
  R.union(
    R.map(
      R.filter(
        pair.after,
        (decision, rowId) => !O.exists(R.get(pair.before, rowId), (earlier) => Eq.equals(earlier, decision))
      ),
      (decision): O.Option<RowDecision> => O.some(decision)
    ),
    R.map(
      R.filter(pair.before, (_, rowId) => !R.has(pair.after, rowId)),
      (): O.Option<RowDecision> => O.none()
    ),
    (changed) => changed
  )

/**
 * The SKUs the person typed, as one text: a change means the server must say again which items are already there.
 * Only the rows where one was typed count.
 */
export const typedSkus = (decisions: SavedDecisions): string =>
  A.join(
    A.flatMap(R.toEntries(decisions), ([rowId, decision]) =>
      O.match(R.get(decision.edits, "sku"), { onNone: A.empty, onSome: (sku) => [`${rowId}=${sku}`] })
    ),
    "|"
  )

/** A row's decision with nothing in it. */
const nothingDecided: RowDecision = decisionFromFlags({})

/**
 * True when the two decisions of a row say the same: one with nothing in it says what none at all says.
 *
 * @example sameDecision(O.none(), O.some(decisionFromFlags({}))) // true
 */
export const sameDecision: {
  (other: O.Option<RowDecision>): (one: O.Option<RowDecision>) => boolean
  (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean
} = dual(2, (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean => {
  const meaningful = (decision: O.Option<RowDecision>) => O.filter(decision, (said) => !Eq.equals(said, nothingDecided))
  return Eq.equals(meaningful(one), meaningful(other))
})

/** These decisions of a row, each once. */
export const eachDecision = (several: ReadonlyArray<O.Option<RowDecision>>): ReadonlyArray<O.Option<RowDecision>> =>
  A.dedupeWith(several, (one, other) => sameDecision(one, other))

export const hasDecision: {
  (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean
  (one: O.Option<RowDecision>): (several: ReadonlyArray<O.Option<RowDecision>>) => boolean
} = dual(2, (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean =>
  A.some(several, (other) => sameDecision(other, one))
)

// -- What the draft holds --------------------------------------------------------------------------------------------

/** True when the draft holds nothing of the person's that the server has not put in a picture the screen has read. */
export const isSettled = (draft: State): boolean =>
  O.isNone(draft.landed) && O.isNone(draft.flight) && R.isEmptyReadonlyRecord(draft.unsent)

/** How many of the person's decisions wait after a save the server did not take: 0 while one is on its way. */
export const notSaved = (draft: State): number =>
  O.isSome(draft.flight) || draft.waitsForPicture ? 0 : A.length(A.filter(R.values(draft.unsent), (side) => !side.live))

/**
 * The draft let go, or ended: nothing of it is left. Its epoch goes on (the next visit's region is another one), and so
 * do its ids: the save that was out is remembered, so its answer, when it comes, is never taken for another's.
 *
 * @example startAgain(draft).unsent // {}
 */
export const startAgain = (draft: State): State =>
  State.make({
    epoch: draft.epoch + 1,
    lastId: draft.lastId,
    // What this tab sent of a row and may be on the server is still so on the next visit.
    sentBefore: draft.sentBefore,
    // Whoever lets a draft go with a save out accounts for its rows (kept, or named); `closing` says which it did not.
    strays: O.match(draft.flight, {
      onNone: () => draft.strays,
      onSome: (flight) => ({
        ...draft.strays,
        [flight.id]: Stray.make({ rows: flight.rows })
      })
    })
  })
