/**
 * A draft's confirm: what is sent with it, and what holds it back until a newer picture is read.
 * Its package's own: the events of the draft (`DraftTransition.rules.ts`) confirm through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"

import { changesBetween, deltaOf, hasDecision, heldAt, heldDecisions, only, sameDecision } from "./Draft.rules.ts"
import { changesOf, shown } from "./DraftHolds.rules.ts"
import { lined } from "./DraftLines.rules.ts"
import { matchWithin, oldestOf } from "./DraftParts.rules.ts"
import { sending } from "./DraftSends.rules.ts"
import { ConfirmPhase } from "./values/ConfirmPhase.value.ts"
import { Flight } from "./values/Flight.value.ts"
import { HeldBack } from "./values/HeldBack.value.ts"
import { Intent } from "./values/Intent.value.ts"
import type { Side } from "./values/Side.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"

/** Why a confirm is held back: the revision its newer picture is at, the accepts taken back, and the server's words. */
interface HoldWhy {
  readonly until: number
  readonly accepts: ReadonlyArray<StaleAccept>
  /** The server's sentence when a stored item the confirm compares with changed and the import did not. */
  readonly said: O.Option<string>
}

/**
 * The confirm is not made: the import changed since the picture it was pressed on, or a stored item it compares with
 * did. Said on the screen: nothing was imported, and the newer picture is asked for (`read` false) or has been read,
 * with the rows `counted` as decided otherwise so far and any accepts taken back, or the server's words naming the item.
 * The person's rows are saved as any decision is.
 */
export const holdingBack: {
  (draft: State, why: HoldWhy): State
  (why: HoldWhy): (draft: State) => State
} = dual(2, (draft: State, why: HoldWhy): State => {
  const before = O.match(draft.heldBack, { onNone: () => HeldBack.make({}), onSome: identity })
  return reached({
    ...draft,
    confirm: ConfirmPhase.Enum.Idle,
    seenWhileWaiting: O.none(),
    heldUntil: O.isSome(draft.heldBack) ? Math.max(draft.heldUntil, why.until) : why.until,
    heldBack: HeldBack.makeOption(
      {
        read: false,
        apart: before.apart,
        accepts: [...before.accepts, ...why.accepts],
        said: O.orElse(why.said, () => before.said)
      },
      { disableChecks: true }
    )
  })
})

/**
 * A held-back confirm, as the screen holds it now: read once the picture held has reached the revision it waits for
 * (and read from then on), with the rows the server decides otherwise than when the person pressed.
 */
export const reached = (draft: State): State =>
  O.match(draft.heldBack, {
    onNone: () => draft,
    onSome: (why) => {
      const read = why.read || (O.isSome(draft.held) && heldAt(draft) >= draft.heldUntil)
      // Rows whose decisions were taken back are named apart, not counted again here.
      const apart = R.keys(
        R.filter(
          changesBetween({ before: draft.pressedOn, after: shown(draft) }),
          (_change, rowId) => !A.some(why.accepts, (taken) => taken.rowId === rowId)
        )
      ).length
      return read === why.read && apart === why.apart
        ? draft
        : State.make(
            { ...draft, heldBack: HeldBack.makeOption({ ...why, read, apart }, { disableChecks: true }) },
            { disableChecks: true }
          )
    }
  })

/**
 * True when a row can ride with a confirm on the picture held: the server does not judge a confirm's rows one by one,
 * it makes it only while it is at that picture, so what a row that waited stands over is compared with that very
 * picture. A row with parts from before and after a match, or over what a match may have left, is the server's to judge
 * first.
 */
const rides: {
  (side: Side, rowId: string): (draft: State) => boolean
  (draft: State, side: Side, rowId: string): boolean
} = dual(3, (draft: State, side: Side, rowId: string): boolean => {
  const theirs = R.get(heldDecisions(draft), rowId)
  return (
    O.isNone(matchWithin(draft, side)) &&
    (side.live || sameDecision(side.decision, theirs) || hasDecision(side.seen, theirs))
  )
})

/**
 * Sends the confirm, when the screen holds a picture with nothing of the person's on its way over it: it names that
 * picture's revision and carries the rows not sent yet, which are what the screen shows over it. The rows ride in
 * `flight`, so no save goes out beside the confirm. Nothing is confirmed while a line asks (Benjamin, 2026-11-21: "Wait
 * until she picks"), whether pressed now or waiting on a save.
 */
export const confirming = (input: State): Stepped => {
  const draft = lined(input)
  if (!R.isEmptyReadonlyRecord(draft.lines)) {
    return only(
      State.make(
        { ...draft, confirm: ConfirmPhase.Enum.Idle, seenWhileWaiting: O.none(), stopped: draft.stopped + 1 },
        { disableChecks: true }
      )
    )
  }
  if (O.isNone(draft.held))
    return only(State.make({ ...draft, confirm: ConfirmPhase.Enum.Idle }, { disableChecks: true }))
  if (!R.every(draft.unsent, (side, rowId) => rides(draft, side, rowId))) {
    const saved = sending(State.make({ ...draft, confirm: ConfirmPhase.Enum.Waiting }, { disableChecks: true }))
    return O.isSome(saved.state.flight)
      ? saved
      : { ...saved, state: { ...saved.state, confirm: ConfirmPhase.Enum.Idle } }
  }
  const id = draft.lastId + 1
  const { revision } = draft.held.value
  return Stepped.make(
    {
      state: {
        ...draft,
        lastId: id,
        flight: O.some(Flight.make({ id, rows: draft.unsent }, { disableChecks: true })),
        unsent: {},
        confirm: ConfirmPhase.Enum.Out,
        seenWhileWaiting: O.none(),
        confirmOn: revision
      },
      intents: [
        Intent.cases.Confirm.make(
          {
            id,
            revision,
            madeOn: R.map(draft.unsent, oldestOf),
            delta: deltaOf(changesOf(draft.unsent))
          },
          { disableChecks: true }
        )
      ]
    },
    { disableChecks: true }
  )
}
