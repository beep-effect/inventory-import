/**
 * Pure rules for the catalog review draft, its decisions and the ordered work from one transition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { constVoid, dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { DraftDelta } from "./values/DraftDelta.value.ts"
import type { Sides } from "./values/Side.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"
import { Stray } from "./values/Stray.value.ts"

/**
 * The rows that are out.
 *
 * @category getters
 */
export const flying = (draft: State): Sides =>
  O.match(draft.flight, { onNone: () => ({}), onSome: (flight) => flight.rows })

/**
 * The rows an answer said the server holds, over the picture held.
 *
 * @category getters
 */
export const landedRows = (draft: State): RowChanges =>
  O.match(draft.landed, { onNone: () => ({}), onSome: (landed) => landed.rows })

/**
 * The revision of the picture held, or 0 before one is.
 *
 * @category getters
 */
export const heldAt = (draft: State): number =>
  O.match(draft.held, { onNone: () => 0, onSome: (held) => held.revision })

/**
 * The decisions of the picture held.
 *
 * @category getters
 */
export const heldDecisions = (draft: State): SavedDecisions =>
  O.match(draft.held, { onNone: (): SavedDecisions => ({}), onSome: (held) => held.decisions })

/**
 * The decisions the server is known to hold: the picture held, with what answers have said since over it.
 *
 * @category getters
 */
export const known = (draft: State): SavedDecisions => over(heldDecisions(draft), landedRows(draft))

/**
 * A draft with nothing to do about it.
 *
 * @category constructors
 */
export const only = (draft: State): Stepped => Stepped.make({ state: draft })

/**
 * Runs a second transition on the first transition's draft and keeps both sets of intents in order.
 *
 * @category combinators
 */
export const thenStep: {
  /**
   * Data-first: continue a transition whose result you already hold.
   *
   * **Example** (Keeping earlier work when the next step asks for none)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { only, thenStep } from "@inventory/catalog-web/Draft/Draft.rules"
   * import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
   * import { Stepped } from "@inventory/catalog-web/Draft/values/Stepped.value"
   *
   * const requested = Stepped.make({ state: DraftState.initial, intents: [DraftState.Intent.cases.Ask.make({})] })
   * A.map(thenStep(requested, only).intents, (intent) => intent._tag)
   * // => ["Ask"]
   * ```
   */
  (first: Stepped, next: (draft: State) => Stepped): Stepped
  /**
   * Data-last: supply the next transition for use in a pipe.
   *
   * **Example** (Continuing from the draft held by the first step)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { only, startAgain, thenStep } from "@inventory/catalog-web/Draft/Draft.rules"
   * import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
   *
   * const closed = only(startAgain(DraftState.initial))
   * pipe(closed, thenStep((draft) => only(startAgain(draft)))).state.epoch - DraftState.initial.epoch
   * // => 2
   * ```
   */
  (next: (draft: State) => Stepped): (first: Stepped) => Stepped
} = dual(2, (first: Stepped, next: (draft: State) => Stepped): Stepped => {
  const second = next(first.state)
  return Stepped.make({ state: second.state, intents: [...first.intents, ...second.intents] })
})

// -- Decisions -------------------------------------------------------------------------------------------------------

/**
 * Applies the person's row decisions and removals to the decisions already held.
 *
 * @category combinators
 */
export const over: {
  /**
   * Data-last: supply the changes before the decisions they apply to.
   *
   * **Example** (Adding a decision without disturbing other rows)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as R from "effect/Record"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { over } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * const kept = decisionFromFlags({ kept: true })
   * R.keys(pipe({ a: kept }, over({ b: O.some(kept) })))
   * // => ["a", "b"]
   * ```
   */
  (changes: RowChanges): (decisions: SavedDecisions) => SavedDecisions
  /**
   * Data-first: apply changes to decisions you already hold.
   *
   * **Example** (Taking back a row's decision)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { over } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * over({ a: decisionFromFlags({ kept: true }) }, { a: O.none() })
   * // => {}
   * ```
   */
  (decisions: SavedDecisions, changes: RowChanges): SavedDecisions
} = dual(2, (decisions: SavedDecisions, changes: RowChanges): SavedDecisions =>
  // A changed row keeps its place, a row taken back leaves it, and a newly decided row comes after the rest.
  R.union(
    R.filterMap(decisions, (decision, rowId) =>
      O.match(R.get(changes, rowId), { onNone: () => Result.succeed(decision), onSome: Result.fromOption(constVoid) })
    ),
    R.getSomes(changes),
    (changed) => changed
  )
)

/**
 * Splits pending changes into decisions to save and decisions to take back.
 *
 * @category converting
 */
export const deltaOf = (changes: RowChanges): DraftDelta =>
  DraftDelta.make({ set: R.getSomes(changes), clear: R.keys(R.filter(changes, O.isNone)) })

/**
 * What an action changed, from the decisions the screen showed before it and after it: the rows whose decision is
 * another, and the rows that have none any more. Both are the screen's own; neither is the server's picture.
 *
 * **Example** (Finding both a removal and a new decision)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as R from "effect/Record"
 *
 * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { changesBetween } from "@inventory/catalog-web/Draft/Draft.rules"
 *
 * const kept = decisionFromFlags({ kept: true })
 * const out = decisionFromFlags({ out: true })
 * const changed = changesBetween({ before: { a: kept }, after: { b: out } })
 * const observed = [O.exists(R.get(changed, "a"), O.isNone), O.exists(R.get(changed, "b"), O.isSome)]
 * observed
 * // => [true, true]
 * ```
 *
 * @category getters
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
 *
 * @category getters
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
 * @category predicates
 */
export const sameDecision: {
  /**
   * Data-last: compare every candidate with the same decision.
   *
   * **Example** (Matching only candidates that leave the row undecided)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * const candidates = [O.none(), O.some(decisionFromFlags({ out: true }))]
   * A.length(A.filter(candidates, sameDecision(O.none())))
   * // => 1
   * ```
   */
  (other: O.Option<RowDecision>): (one: O.Option<RowDecision>) => boolean
  /**
   * Data-first: compare two decisions held together.
   *
   * **Example** (An empty decision has the same meaning as no decision)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { sameDecision } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * sameDecision(O.none(), O.some(decisionFromFlags({})))
   * // => true
   * ```
   */
  (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean
} = dual(2, (one: O.Option<RowDecision>, other: O.Option<RowDecision>): boolean => {
  const meaningful = (decision: O.Option<RowDecision>) => O.filter(decision, (said) => !Eq.equals(said, nothingDecided))
  return Eq.equals(meaningful(one), meaningful(other))
})

/**
 * These decisions of a row, each once.
 *
 * @category getters
 */
export const eachDecision = (several: ReadonlyArray<O.Option<RowDecision>>): ReadonlyArray<O.Option<RowDecision>> =>
  A.dedupeWith(several, (one, other) => sameDecision(one, other))

/**
 * Checks whether any candidate records the same decision for the row.
 *
 * @category predicates
 */
export const hasDecision: {
  /**
   * Data-first: look for a decision in the candidates you already hold.
   *
   * **Example** (Finding an undecided row among the candidates)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { hasDecision } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * hasDecision([O.some(decisionFromFlags({}))], O.none())
   * // => true
   * ```
   */
  (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean
  /**
   * Data-last: supply the decision to look for before the candidates.
   *
   * **Example** (Checking whether another tab left the row out)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   *
   * import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { hasDecision } from "@inventory/catalog-web/Draft/Draft.rules"
   *
   * pipe([O.none()], hasDecision(O.some(decisionFromFlags({ out: true }))))
   * // => false
   * ```
   */
  (one: O.Option<RowDecision>): (several: ReadonlyArray<O.Option<RowDecision>>) => boolean
} = dual(2, (several: ReadonlyArray<O.Option<RowDecision>>, one: O.Option<RowDecision>): boolean =>
  A.some(several, (other) => sameDecision(other, one))
)

// -- What the draft holds --------------------------------------------------------------------------------------------

/**
 * True when the draft holds nothing of the person's that the server has not put in a picture the screen has read.
 *
 * @category predicates
 */
export const isSettled = (draft: State): boolean =>
  O.isNone(draft.landed) && O.isNone(draft.flight) && R.isEmptyReadonlyRecord(draft.unsent)

/**
 * How many of the person's decisions wait after a save the server did not take: 0 while one is on its way.
 *
 * @category getters
 */
export const notSaved = (draft: State): number =>
  O.isSome(draft.flight) || draft.waitsForPicture ? 0 : A.length(A.filter(R.values(draft.unsent), (side) => !side.live))

/**
 * The draft let go, or ended: nothing of it is left. Its epoch goes on (the next visit's region is another one), and so
 * do its ids: the save that was out is remembered, so its answer, when it comes, is never taken for another's.
 *
 * **Example** (Opening a fresh review epoch without reusing save IDs)
 *
 * ```ts
 * import { startAgain } from "@inventory/catalog-web/Draft/Draft.rules"
 * import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
 *
 * const next = startAgain(DraftState.State.make({ epoch: 3, lastId: 7 }))
 * const observed = [next.epoch, next.lastId]
 * observed
 * // => [4, 7]
 * ```
 *
 * @category combinators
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
