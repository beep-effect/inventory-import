/**
 * The review draft for one import. The pure transition `update` takes an event and returns the new draft and the
 * actions its caller should perform, so every event ordering can be tested without a server.
 *
 * **Details**
 *
 * 1. What is sent is what the person did. A save and a confirm carry the rows the person changed here and nothing else;
 *    the server's picture is something the screen follows, never the base a difference is worked out from. A confirm
 *    names the revision of the picture the screen holds, and is refused when the draft is at another.
 * 2. The server decides whether a row that waited may be written. A row that waited (its save failed, it was kept
 *    across a reload, a closed tab kept it, the person picked it on a line, somebody saved since it was pressed) goes
 *    with `over`: the decisions this tab knows the server may hold of it. The server writes it only while it holds one
 *    of them, and names it decided since otherwise. So nothing is asked before a row goes, and no picture is judged
 *    first. A press that never waited goes without `over`: the last one stands.
 * 3. What the server may hold of a row (`Side.seen`) is what it was known to hold when the person began deciding it,
 *    then each decision of hers that was sent and whose fate is not known. An answer trims that to what it stored.
 * 4. An answer belongs to its save or confirm by the id it was sent with. One of another id settles nothing here; what
 *    it proves of the server is still used.
 * 5. A decision of the person's is on the server, waiting (`unsent`, or on its way in `flight`), a side of its row's
 *    line, or named. A row has a line while more than one answer of it is alive (this tab's, each closed tab's, and
 *    what the server holds when that is none of them) or the server refused one. Every line comes from one rule
 *    (`lined`), run after everything that happens: a side the server comes to hold goes, what somebody decided since is
 *    said as theirs, and a line with nothing left to ask goes, its one decision waiting again.
 * 6. A column matched again takes back what was decided before it, and the server judges that by the one revision a row
 *    names. Each part of a decision keeps the revision it was made on; a row with parts from before and after a match is
 *    sent as its older parts first, so the server judges them on their own revision, and whole once that is answered.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { isSettled, over, sameDecision } from "./Draft.rules.ts"
import { reached } from "./DraftConfirm.rules.ts"
import { shown } from "./DraftHolds.rules.ts"
import { lined } from "./DraftLines.rules.ts"
import { transition } from "./DraftTransition.rules.ts"
import { Intent } from "./values/Intent.value.ts"
import { Message } from "./values/Message.value.ts"
import { Said } from "./values/Said.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"

/**
 * The catalog review draft on one screen
 *
 * **Details**
 *
 * The draft held by one screen for an import.
 *
 * @category models
 */
export { State }

/**
 * An event received by the review draft
 *
 * **Details**
 *
 * The page and server events that can advance a draft.
 *
 * @category models
 */
export { Message }

/**
 * Work a draft transition asks its caller to perform
 *
 * **Details**
 *
 * The actions a draft transition asks its caller to perform.
 *
 * @category models
 */
export { Intent }

/**
 * A draft of an import nobody has opened.
 *
 * @category constructors
 */
export const initial = State.make({})

/**
 * Whether all of the person’s decisions have reached the picture read from the server.
 *
 * @category predicates
 */
export const settled = isSettled

/** True when two screens show the same decision on every row: one with nothing in it reads as none. */
const sameShown: {
  (other: SavedDecisions): (one: SavedDecisions) => boolean
  (one: SavedDecisions, other: SavedDecisions): boolean
} = dual(2, (one: SavedDecisions, other: SavedDecisions): boolean =>
  A.every(A.dedupe([...R.keys(one), ...R.keys(other)]), (rowId) => sameDecision(R.get(one, rowId), R.get(other, rowId)))
)

/**
 * Applies one event to the review draft and returns the new state and the intents to perform.
 *
 * @category getters
 */
export const update: {
  /**
   * Data-last: supply the event for use in a pipe.
   *
   * **Example** (A match start records progress without asking for work)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
   *
   * const next = pipe(DraftState.initial, DraftState.update(DraftState.Message.cases.MatchStarted.make({})))
   * const observed = [next.state.matching, next.intents.length]
   * observed
   * // => [true, 0]
   * ```
   */
  (event: Message): (draft: State) => Stepped
  /**
   * Data-first: advance the draft you already hold with a new event.
   *
   * **Example** (Holding the revision from the first server view)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
   *
   * const view = DraftState.Message.cases.ViewArrived.make({
   *   revision: 4,
   *   decisions: {},
   *   open: true,
   *   confirms: 0,
   *   waiting: false,
   *   matches: [],
   *   takenBack: []
   * })
   * O.getOrElse(O.map(DraftState.update(DraftState.initial, view).state.held, (held) => held.revision), () => 0)
   * // => 4
   * ```
   */
  (draft: State, event: Message): Stepped
} = dual(2, (draft: State, event: Message): Stepped => {
  const stepped = transition(draft, event)
  // The import is asked for once per event, however many parts of the transition want a fresh picture.
  const asks = A.findFirstIndex(stepped.intents, Intent.guards.Ask)
  const effects = O.match(asks, {
    onNone: () => stepped.intents,
    onSome: (first) => A.filter(stepped.intents, (effect, at) => at === first || !Intent.guards.Ask(effect))
  })
  return told(Stepped.make({ state: reached(lined(stepped.state)), intents: effects }), draft, event)
})

/**
 * The rule every transition is held to, whatever it did: when what the screen shows is another thing after an event
 * that was not the person's own decision, the region is told to start again. Its own state (the decisions it drew,
 * their undo history) would otherwise go on saying what it said, while the totals and the confirm say the new
 * thing. A transition that says so itself (with its own `announce`) is left as it is.
 */
const told: {
  (before: State, event: Message): (stepped: Stepped) => Stepped
  (stepped: Stepped, before: State, event: Message): Stepped
} = dual(3, (stepped: Stepped, before: State, event: Message): Stepped => {
  if (A.some(stepped.intents, Intent.guards.Restart) || O.isNone(before.held)) return stepped
  // The person's own press is drawn by the region as she made it; where the screen shows another thing for it (the row
  // went onto a line: somebody decided it since), the region is drawn again from what is shown.
  if (Message.guards.Decided(event)) {
    return sameShown(over(shown(before), event.changes), shown(stepped.state)) ? stepped : redrawn(stepped, false)
  }
  // The draft was let go while nobody looked: the next visit reads it anew, and the region must too. A return inside
  // the idle time would otherwise find the region as it was, over a view that may have changed meanwhile.
  if (O.isNone(stepped.state.held)) {
    return stepped.state.onScreen
      ? stepped
      : Stepped.make({
          state: stepped.state,
          intents: [...stepped.intents, Intent.cases.Restart.make({ announce: false })]
        })
  }
  if (Eq.equals(shown(before), shown(stepped.state))) return stepped
  return redrawn(stepped, changedElsewhere(stepped, event))
})

/** The region told to start again over a new epoch of the draft, said as a change on another screen or not. */
const redrawn: {
  (announce: boolean): (stepped: Stepped) => Stepped
  (stepped: Stepped, announce: boolean): Stepped
} = dual(2, (stepped: Stepped, announce: boolean): Stepped =>
  Stepped.make({
    state: { ...stepped.state, epoch: stepped.state.epoch + 1 },
    intents: [...stepped.intents, Intent.cases.Restart.make({ announce })]
  })
)

/**
 * Whether what the screen shows changed on another screen: not the person's own pick or press, a save refused, or
 * accepts taken back (said in their own words).
 */
const changedElsewhere: {
  (event: Message): (stepped: Stepped) => boolean
  (stepped: Stepped, event: Message): boolean
} = dual(
  2,
  (stepped: Stepped, event: Message): boolean =>
    !Message.isAnyOf(["Settled", "ConfirmPressed", "SaveRefused"])(event) &&
    !A.some(stepped.intents, (effect) => Intent.guards.Say(effect) && Said.guards.AcceptsTakenBack(effect.what))
)
