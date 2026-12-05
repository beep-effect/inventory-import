/**
 * Pure rules for the decisions a review draft holds, as the kept rows and the lines above the review read them.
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

import type { Sides } from "./values/Side.value.ts"
import type { RowChanges, RowDecision, State } from "./values/State.value.ts"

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
  return one.pipe(meaningful, Eq.equals(meaningful(other)))
})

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
