/**
 * A draft's sends: what one save carries when nothing is out, the rows that come back from one whose fate is not known
 * or that wrote none, and what this browser keeps of what waits. Its package's own: the saves, the confirm, the
 * pictures and the presses beside this one send through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { deltaOf, eachDecision, flying, only } from "./Draft.rules.ts"
import { noSides, overBound } from "./DraftHolds.data.ts"
import { changeLatest, changesOf, editing, latest, noneLive } from "./DraftHolds.rules.ts"
import { lined } from "./DraftLines.rules.ts"
import { firstSent, matchWithin, oldestOf } from "./DraftParts.rules.ts"
import { Flight } from "./values/Flight.value.ts"
import { Intent } from "./values/Intent.value.ts"
import type { Sides } from "./values/Side.value.ts"
import { Side } from "./values/Side.value.ts"
import type { RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"
import { Waiting } from "./values/Waiting.value.ts"

// -- Sends -----------------------------------------------------------------------------------------------------------

/**
 * What a row that waited may be written over: what the server may hold of it from this tab (`Side.seen`), the decision
 * sent before and still of a fate not known among them, so a save of hers partly written (a part not applied, or taken
 * back by a match since) and whose answer was lost is found as hers. The server judges each named decision with what a
 * match, or the save itself, did not apply of it. A decision never sent is never named: a first send names only what
 * the server was known to hold. Named by value, a colleague's decision equal to one of these is written over as hers;
 * the server cannot tell the two apart.
 */
const overOf = (side: Side): ReadonlyArray<O.Option<RowDecision>> => A.takeRight(eachDecision(side.seen), overBound)

/**
 * Sends what waits when nothing is out: one save carries every row changed since the last one was sent.
 *
 * @category combinators
 */
export const sending = (input: State): Stepped => {
  const draft = lined(input)
  if (O.isSome(draft.flight) || R.isEmptyReadonlyRecord(draft.unsent)) return only(draft)
  // With no picture held (the draft was let go, and the step has not read the import since) nothing says whether the
  // import can still be decided; nor while a picture is awaited after a confirm that was refused or lost.
  if (O.isNone(draft.held) || draft.waitsForPicture)
    return Stepped.make({ state: draft, intents: [Intent.cases.Ask.make({})] })
  const rows = R.map(draft.unsent, (side) => firstSent(draft, side))
  const id = draft.lastId + 1
  return Stepped.make({
    state: {
      ...draft,
      lastId: id,
      flight: O.some(Flight.make({ id, rows })),
      unsent: R.filter(draft.unsent, (side) => O.isSome(matchWithin(draft, side)))
    },
    intents: [
      Intent.cases.Send.make({
        id,
        delta: deltaOf(changesOf(rows)),
        madeOn: R.map(rows, oldestOf),
        over: R.map(
          R.filter(rows, (side) => !side.live),
          overOf
        )
      })
    ]
  })
}

/**
 * The rows that were out go back under whatever was decided since, with what the server may now hold of each: none of
 * them is live any more.
 */
const backToUnsent: {
  (rows: Sides, mayHold: (sent: Side) => Side["seen"]): (draft: State) => State
  (draft: State, rows: Sides, mayHold: (sent: Side) => Side["seen"]): State
} = dual(3, (draft: State, rows: Sides, mayHold: (sent: Side) => Side["seen"]): State =>
  editing(noneLive(State.make({ ...draft, flight: O.none() })), (book) => {
    for (const [rowId, sent] of R.toEntries(rows)) {
      if (O.isSome(latest(book, rowId))) {
        changeLatest(book, rowId, (side) =>
          O.some(Side.make({ ...side, seen: eachDecision([...side.seen, ...mayHold(sent)]) }))
        )
      } else {
        book.unsent[rowId] = { ...sent, live: false, seen: eachDecision([...sent.seen, ...mayHold(sent)]) }
      }
    }
  })
)

/**
 * Back, with a fate not known: the server may hold each of them.
 *
 * @category combinators
 */
export const landingUnknown: {
  /**
   * Data-first. Allowing the server to have stored the unanswered decision.
   *
   * **Example** (Allowing the server to have stored the unanswered decision)
   *
   * ```ts
   * import { landingUnknown } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(decisionOf({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * landingUnknown(State.make({}), { sku: side }).unsent.sku?.seen.length // => 2
   * ```
   */
  (draft: State, rows: Sides): State
  /**
   * Data-last. Returning the unsaved row to the pending changes.
   *
   * **Example** (Returning the unsaved row to the pending changes)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { landingUnknown } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(decisionOf({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * R.keys(landingUnknown({ sku: side })(State.make({})).unsent) // => ["sku"]
   * ```
   */
  (rows: Sides): (draft: State) => State
} = dual(2, (draft: State, rows: Sides): State => backToUnsent(draft, rows, (sent) => [sent.decision]))

/**
 * Back, with the server's word that it wrote none of them.
 *
 * @category combinators
 */
export const notLanded: {
  /**
   * Data-first. Keeping only the previous server value after a refused save.
   *
   * **Example** (Keeping only the previous server value after a refused save)
   *
   * ```ts
   * import { notLanded } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(decisionOf({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * notLanded(State.make({}), { sku: side }).unsent.sku?.seen.length // => 1
   * ```
   */
  (draft: State, rows: Sides): State
  /**
   * Data-last. Returning the unsaved row to the pending changes.
   *
   * **Example** (Returning the unsaved row to the pending changes)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { notLanded } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { decisionOf } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
   * import * as O from "effect/Option"
   *
   * const decision = O.some(decisionOf({ accepted: ["uom", "unitCost"] }))
   * const side = Side.make({ decision, madeOn: 5, dates: { "accept:uom": 2 }, here: true, refused: O.none(), overtaken: false })
   *
   * R.keys(notLanded({ sku: side })(State.make({})).unsent) // => ["sku"]
   * ```
   */
  (rows: Sides): (draft: State) => State
} = dual(2, (draft: State, rows: Sides): State => backToUnsent(draft, rows, () => []))

/**
 * The rows out with this id: none where another save or confirm is out, or none is.
 *
 * @category combinators
 */
export const outWith: {
  /**
   * Data-first. Reading the rows for the current request.
   *
   * **Example** (Reading the rows for the current request)
   *
   * ```ts
   * import { outWith } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Flight } from "@inventory/catalog-web/Draft/values/Flight.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ flight: O.some(Flight.make({ id: 2, rows: {} })) })
   *
   * outWith(draft, 2) // => O.some({})
   * ```
   */
  (draft: State, id: number): O.Option<Sides>
  /**
   * Data-last. Ignoring a reply for the previous request.
   *
   * **Example** (Ignoring a reply for the previous request)
   *
   * ```ts
   * import { outWith } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Flight } from "@inventory/catalog-web/Draft/values/Flight.value"
   * import * as O from "effect/Option"
   *
   * const draft = State.make({ flight: O.some(Flight.make({ id: 2, rows: {} })) })
   *
   * O.isNone(outWith(1)(draft)) // => true
   * ```
   */
  (id: number): (draft: State) => O.Option<Sides>
} = dual(2, (draft: State, id: number): O.Option<Sides> =>
  O.map(
    O.filter(draft.flight, (flight) => flight.id === id),
    (flight) => flight.rows
  )
)

/**
 * An answer nobody waits for any more has come: nothing is remembered of its save.
 *
 * @category combinators
 */
export const withoutStray: {
  /**
   * Data-first. Clearing the save whose reply has arrived.
   *
   * **Example** (Clearing the save whose reply has arrived)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { withoutStray } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   *
   * const draft = State.make({ strays: { "3": Stray.make({ rows: {} }) } })
   *
   * R.keys(withoutStray(draft, 3).strays) // => []
   * ```
   */
  (draft: State, id: number): State
  /**
   * Data-last. Keeping the outstanding save on an unrelated reply.
   *
   * **Example** (Keeping the outstanding save on an unrelated reply)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { withoutStray } from "@inventory/catalog-web/Draft/DraftSends.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
   *
   * const draft = State.make({ strays: { "3": Stray.make({ rows: {} }) } })
   *
   * R.keys(withoutStray(2)(draft).strays) // => ["3"]
   * ```
   */
  (id: number): (draft: State) => State
} = dual(2, (draft: State, id: number): State =>
  R.has(draft.strays, `${id}`) ? State.make({ ...draft, strays: R.remove(draft.strays, `${id}`) }) : draft
)

// -- What this browser keeps -----------------------------------------------------------------------------------------

/**
 * The person's decisions the server has not taken (waiting, on their way, on a line; or left over by an import that was
 * closed), for this browser to keep: none when there are none. The fate of a save that is out is not known after a
 * reload: what it carries may be on the server.
 *
 * @category getters
 */
export const waiting = (draft: State): O.Option<Waiting> => {
  if (draft.ended) {
    return O.map(draft.leftOver, (named) =>
      Waiting.make({
        rows: noSides,
        lines: {},
        confirms: draft.confirms,
        leftOver: O.some(named)
      })
    )
  }
  const { lines, unsent: rows } = landingUnknown(draft, flying(draft))
  return R.isEmptyReadonlyRecord(rows) && R.isEmptyReadonlyRecord(lines)
    ? O.none()
    : O.some(Waiting.make({ rows, lines, confirms: draft.confirms, leftOver: O.none() }))
}
