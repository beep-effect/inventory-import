/**
 * The review's draft for one import, as one pure transition: what one event does to a draft (`Draft.state.ts`), and
 * what to do about it. It says what to send and what to ask; it sends and asks nothing itself, so every ordering of
 * what can happen is tested without a server.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import type { Draft } from "./Draft.state.ts"
import { DraftEffect, DraftEvent, Said, Stepped, over, sameDecision } from "./Draft.state.ts"
import { reached } from "./internal/draftConfirm.ts"
import { transition } from "./internal/draftEvents.ts"
import { shown } from "./internal/draftHolds.ts"
import { lined } from "./internal/draftLines.ts"

/** True when two screens show the same decision on every row: one with nothing in it reads as none. */
const sameShown: {
  (other: SavedDecisions): (one: SavedDecisions) => boolean
  (one: SavedDecisions, other: SavedDecisions): boolean
} = dual(2, (one: SavedDecisions, other: SavedDecisions): boolean =>
  A.every(A.dedupe([...R.keys(one), ...R.keys(other)]), (rowId) => sameDecision(R.get(one, rowId), R.get(other, rowId)))
)

/**
 * What one event does to a draft, and what to do about it.
 *
 * @example step(emptyDraft, DraftEvent.cases.ViewArrived.make({waiting: false, matches: [], takenBack: [],  revision: 4, decisions: {}, open: true, confirms: 0 })).draft.held // some: revision 4
 */
export const step: {
  (event: DraftEvent): (draft: Draft) => Stepped
  (draft: Draft, event: DraftEvent): Stepped
} = dual(2, (draft: Draft, event: DraftEvent): Stepped => {
  const stepped = transition(draft, event)
  // The import is asked for once per event, however many parts of the transition want a fresh picture.
  const asks = A.findFirstIndex(stepped.effects, DraftEffect.guards.Ask)
  const effects = O.match(asks, {
    onNone: () => stepped.effects,
    onSome: (first) => A.filter(stepped.effects, (effect, at) => at === first || !DraftEffect.guards.Ask(effect))
  })
  return told(Stepped.make({ draft: reached(lined(stepped.draft)), effects }, { disableChecks: true }), draft, event)
})

/**
 * The rule every transition is held to, whatever it did: when what the screen shows is another thing after an event
 * that was not the person's own decision, the region is told to start again. Its own state (the decisions it drew,
 * their undo history) would otherwise go on saying what it said, while the totals and the confirm say the new
 * thing. A transition that says so itself (with its own `announce`) is left as it is.
 */
const told: {
  (before: Draft, event: DraftEvent): (stepped: Stepped) => Stepped
  (stepped: Stepped, before: Draft, event: DraftEvent): Stepped
} = dual(3, (stepped: Stepped, before: Draft, event: DraftEvent): Stepped => {
  if (A.some(stepped.effects, DraftEffect.guards.Restart) || O.isNone(before.held)) return stepped
  // The person's own press is drawn by the region as she made it; where the screen shows another thing for it (the row
  // went onto a line: somebody decided it since), the region is drawn again from what is shown.
  if (DraftEvent.guards.Decided(event)) {
    return sameShown(over(shown(before), event.changes), shown(stepped.draft)) ? stepped : redrawn(stepped, false)
  }
  // The draft was let go while nobody looked: the next visit reads it anew, and the region must too. A return inside
  // the idle time would otherwise find the region as it was, over a view that may have changed meanwhile.
  if (O.isNone(stepped.draft.held)) {
    return stepped.draft.onScreen
      ? stepped
      : Stepped.make(
          { draft: stepped.draft, effects: [...stepped.effects, DraftEffect.cases.Restart.make({ announce: false })] },
          { disableChecks: true }
        )
  }
  if (Eq.equals(shown(before), shown(stepped.draft))) return stepped
  return redrawn(stepped, changedElsewhere(stepped, event))
})

/** The region told to start again over a new epoch of the draft, said as a change on another screen or not. */
const redrawn: {
  (announce: boolean): (stepped: Stepped) => Stepped
  (stepped: Stepped, announce: boolean): Stepped
} = dual(2, (stepped: Stepped, announce: boolean): Stepped =>
  Stepped.make(
    {
      draft: { ...stepped.draft, epoch: stepped.draft.epoch + 1 },
      effects: [...stepped.effects, DraftEffect.cases.Restart.make({ announce })]
    },
    { disableChecks: true }
  )
)

/**
 * Whether what the screen shows changed on another screen: not the person's own pick or press, a save refused, or
 * accepts taken back (said in their own words).
 */
const changedElsewhere: {
  (event: DraftEvent): (stepped: Stepped) => boolean
  (stepped: Stepped, event: DraftEvent): boolean
} = dual(
  2,
  (stepped: Stepped, event: DraftEvent): boolean =>
    !DraftEvent.guards.Settled(event) &&
    !DraftEvent.guards.ConfirmPressed(event) &&
    !DraftEvent.guards.SaveRefused(event) &&
    !A.some(stepped.effects, (effect) => DraftEffect.guards.Say(effect) && Said.guards.AcceptsTakenBack(effect.what))
)
