/**
 * The parts of a row's decision that rest on a column, and the revision each was made on: what a match takes back.
 * Its package's own: the draft's transitions read a decision’s parts through these functions.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"

import { Side } from "./values/Side.value.ts"
import { State } from "./values/State.value.ts"

// -- The parts of a decision a match takes back, and when each was made ----------------------------------------------

/**
 * Which of a decision's parts rest on a column: each accept and undone fix by its field, the stored answer, the keep.
 *
 * @category getters
 */
export const partsOf = (change: O.Option<RowDecision>): ReadonlyArray<string> =>
  O.match(change, {
    onNone: () => [],
    onSome: (decision) => [
      ...A.map(decision.accepted, (field) => `accept:${field}`),
      ...A.map(decision.reverted, (field) => `undo:${field}`),
      ...StoredChoice.match(decision.stored, {
        Undecided: () => [],
        Keep: () => ["stored:keep"],
        Replace: () => ["stored:replace"]
      }),
      ...(hasKeep(decision) ? ["twin"] : [])
    ]
  })

/**
 * A decision with only those of its parts that rest on a column; what rests on none (left out, typed) stays.
 *
 * @category combinators
 */
export const withParts: {
  /**
   * Data-first. Keeping only the accepted unit.
   *
   * **Example** (Keeping only the accepted unit)
   *
   * ```ts
   * import { withParts, partsOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   *
   * const kept = withParts(decision, (part) => part === "accept:uom")
   * partsOf(kept) // => ["accept:uom"]
   * ```
   */
  (change: O.Option<RowDecision>, stays: (part: string) => boolean): O.Option<RowDecision>
  /**
   * Data-last. Removing the acceptance invalidated by a match.
   *
   * **Example** (Removing the acceptance invalidated by a match)
   *
   * ```ts
   * import { withParts, partsOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   *
   * const kept = withParts((part) => part !== "accept:uom")(decision)
   * partsOf(kept) // => ["accept:unitCost"]
   * ```
   */
  (stays: (part: string) => boolean): (change: O.Option<RowDecision>) => O.Option<RowDecision>
} = dual(2, (change: O.Option<RowDecision>, stays: (part: string) => boolean): O.Option<RowDecision> =>
  O.map(change, (decision) =>
    RowDecision.fromParts(
      Struct.assign(decision, {
        accepted: A.filter(decision.accepted, (field) => stays(`accept:${field}`)),
        reverted: A.filter(decision.reverted, (field) => stays(`undo:${field}`)),
        stored: StoredChoice.match(decision.stored, {
          Undecided: () => decision.stored,
          Keep: () => (stays("stored:keep") ? decision.stored : StoredChoice.cases.Undecided.make({})),
          Replace: () => (stays("stored:replace") ? decision.stored : StoredChoice.cases.Undecided.make({}))
        }),
        place:
          !hasKeep(decision) || stays("twin")
            ? decision.place
            : RowPlace.guards.LeftOut(decision.place)
              ? RowPlace.cases.LeftOut.make({ wasKept: false })
              : RowPlace.cases.Open.make({})
      })
    )
  )
)

/**
 * Which parts of each row's decision the server named as not applied.
 *
 * @category predicates
 */
export const partsNamed = (taken: ReadonlyArray<StaleAccept>): ((rowId: string) => (part: string) => boolean) => {
  const byRow = A.groupBy(taken, (one) => one.rowId)
  return (rowId) => {
    const named = A.flatMap(O.match(R.get(byRow, rowId), { onNone: A.empty, onSome: identity }), ({ field, kind }) => {
      const parts: Record<TakenBackKind, ReadonlyArray<string>> = {
        Accept: [`accept:${field}`],
        Undo: [`undo:${field}`],
        Stored: ["stored:keep", "stored:replace"],
        Twin: ["twin"]
      }
      return parts[kind]
    })
    return (part) => A.contains(named, part)
  }
}

/**
 * The revision one part of a decision was made on.
 *
 * @category getters
 */
export const dateOf: {
  /**
   * Data-first. Reading an acceptance carried from revision two.
   *
   * **Example** (Reading an acceptance carried from revision two)
   *
   * ```ts
   * import { dateOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * dateOf(side, "accept:uom") // => 2
   * ```
   */
  (side: Side, part: string): number
  /**
   * Data-last. Dating a new acceptance to its decision.
   *
   * **Example** (Dating a new acceptance to its decision)
   *
   * ```ts
   * import { dateOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * dateOf("accept:unitCost")(side) // => 5
   * ```
   */
  (part: string): (side: Side) => number
} = dual(2, (side: Side, part: string): number =>
  O.match(R.get(side.dates, part), { onNone: () => side.madeOn, onSome: identity })
)

/** The revision of each part of a decision. */
const datesIn = (side: Side): ReadonlyArray<number> =>
  side.decision.pipe(
    partsOf,
    A.map((part) => dateOf(side, part))
  )

/**
 * The earliest revision a decision rests on: that of the earliest of its parts; of the decision, where it has none.
 *
 * @category getters
 */
export const oldestOf = (side: Side): number =>
  A.match(datesIn(side), { onEmpty: () => side.madeOn, onNonEmpty: (dates) => A.min(dates, Order.Number) })

/**
 * The first match that came between the parts of a decision: none where all were made before it, or all after.
 *
 * @category predicates
 */
export const matchWithin: {
  /**
   * Data-first. Finding the first match between two edits.
   *
   * **Example** (Finding the first match between two edits)
   *
   * ```ts
   * import { matchWithin } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * matchWithin(State.make({ matches: [4, 3] }), side) // => O.some(3)
   * ```
   */
  (draft: State, side: Side): O.Option<number>
  /**
   * Data-last. Skipping matches after both edits.
   *
   * **Example** (Skipping matches after both edits)
   *
   * ```ts
   * import { matchWithin } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * O.isNone(matchWithin(side)(State.make({ matches: [7] }))) // => true
   * ```
   */
  (side: Side): (draft: State) => O.Option<number>
} = dual(2, (draft: State, side: Side): O.Option<number> => {
  const dates = datesIn(side)
  const oldest = oldestOf(side)
  return A.match(
    A.filter(draft.matches, (match) => match > oldest && A.some(dates, (date) => date >= match)),
    { onEmpty: O.none, onNonEmpty: (matches) => O.some(A.min(matches, Order.Number)) }
  )
})

/**
 * What is sent of a decision now: its parts from before the first match within it, or all of it where there is none.
 *
 * @category getters
 */
export const firstSent: {
  /**
   * Data-first. Sending the older field before crossing a match.
   *
   * **Example** (Sending the older field before crossing a match)
   *
   * ```ts
   * import { firstSent, partsOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * partsOf(firstSent(State.make({ matches: [3] }), side).decision) // => ["accept:uom"]
   * ```
   */
  (draft: State, side: Side): Side
  /**
   * Data-last. Sending both fields when no match intervenes.
   *
   * **Example** (Sending both fields when no match intervenes)
   *
   * ```ts
   * import { firstSent, partsOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * partsOf(firstSent(side)(State.make({})).decision) // => ["accept:uom", "accept:unitCost"]
   * ```
   */
  (side: Side): (draft: State) => Side
} = dual(2, (draft: State, side: Side): Side =>
  O.match(matchWithin(draft, side), {
    onNone: () => side,
    onSome: (match) =>
      Side.make(Struct.assign(side, { decision: withParts(side.decision, (part) => dateOf(side, part) < match) }))
  })
)

/**
 * When each part of a new decision was made: a part the earlier one had keeps its revision, a new one is of now.
 *
 * @category getters
 */
export const datesOf: {
  /**
   * Data-first. Keeping the earlier date of a retained acceptance.
   *
   * **Example** (Keeping the earlier date of a retained acceptance)
   *
   * ```ts
   * import { datesOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * datesOf(O.some(side), decision, 9)["accept:uom"] // => 2
   * ```
   */
  (earlier: O.Option<Side>, decision: O.Option<RowDecision>, at: number): Side["dates"]
  /**
   * Data-last. Dating a newly added undo to the current revision.
   *
   * **Example** (Dating a newly added undo to the current revision)
   *
   * ```ts
   * import { datesOf } from "@inventory/catalog-web/Draft/DraftParts.rules"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(RowDecision.fromParts({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * const next = O.some(RowDecision.fromParts({ reverted: ["unitCost"] }))
   * datesOf(next, 9)(O.some(side))["undo:unitCost"] // => 9
   * ```
   */
  (decision: O.Option<RowDecision>, at: number): (earlier: O.Option<Side>) => Side["dates"]
} = dual(3, (earlier: O.Option<Side>, decision: O.Option<RowDecision>, at: number): Side["dates"] =>
  O.match(earlier, {
    onNone: () => ({}),
    onSome: (side) => {
      const had = partsOf(side.decision)
      const dated = (part: string) => [part, A.contains(had, part) ? R.get(side.dates, part) : O.some(at)] as const
      return decision.pipe(partsOf, A.map(dated), R.fromEntries, R.getSomes)
    }
  })
)
