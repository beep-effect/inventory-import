/**
 * The pictures of the import a draft follows: one that arrives, one that closes the import, and letting go.
 * Its package's own: the events of the draft (`DraftTransition.rules.ts`) follow a picture through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import {
  changesBetween,
  eachDecision,
  heldAt,
  known,
  only,
  sameDecision,
  startAgain,
  thenStep as then,
  typedSkus
} from "./Draft.rules.ts"
import { holdingBack, reached } from "./DraftConfirm.rules.ts"
import { overBound } from "./DraftHolds.data.ts"
import { editing, holdsNothing, latest, noneLiveSince, shown } from "./DraftHolds.rules.ts"
import { lined } from "./DraftLines.rules.ts"
import { againstImport, decisionsIn, joined, leaving, saidByImport } from "./DraftNaming.rules.ts"
import { sending, waiting } from "./DraftSends.rules.ts"
import { ConfirmPhase } from "./values/ConfirmPhase.value.ts"
import { Intent } from "./values/Intent.value.ts"
import { Message } from "./values/Message.value.ts"
import type { Named } from "./values/Named.value.ts"
import { Picture } from "./values/Picture.value.ts"
import { Said } from "./values/Said.value.ts"
import type { Side } from "./values/Side.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"
import { Stray } from "./values/Stray.value.ts"
import type { TakenBackAt } from "./values/TakenBackAt.value.ts"
import { Waiting } from "./values/Waiting.value.ts"

// -- Pictures --------------------------------------------------------------------------------------------------------

/**
 * A draft nobody looks at keeps nothing once the server has everything.
 *
 * @category combinators
 */
export const letGo = (draft: State): State =>
  !draft.onScreen &&
  holdsNothing(draft) &&
  draft.confirm === ConfirmPhase.Enum.Idle &&
  O.isSome(draft.held) &&
  O.isNone(draft.leftOver)
    ? startAgain(draft)
    : draft

/** After a change to what is held or the person's: the region starts again if what the screen shows is another. */
const restarting = (input: { readonly before: State; readonly after: State; readonly announce: boolean }): Stepped =>
  Eq.equals(shown(input.before), shown(input.after))
    ? only(input.after)
    : Stepped.make({
        state: { ...input.after, epoch: input.after.epoch + 1 },
        intents: [Intent.cases.Restart.make({ announce: input.announce })]
      })

/**
 * The import can no longer be decided (somebody confirmed it, or it was taken back): the draft ends, and nothing is
 * sent to it. Every decision of the person's the server never took is kept aside to be named, each line whole, unless
 * the picture already says it: that was part of what was written.
 *
 * @category combinators
 */
export const closing: {
  /**
   * Data-first. Ending a draft when its import closes.
   *
   * **Example** (Ending a draft when its import closes)
   *
   * ```ts
   * import { closing } from "@inventory/catalog-web/Draft/DraftPictures.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Picture } from "@inventory/catalog-web/Draft/values/Picture.value"
   *
   * const picture = Picture.make({ revision: 4, decisions: {} })
   *
   * closing(State.make({}), picture).state.ended // => true
   * ```
   */
  (draft: State, picture: Picture): Stepped
  /**
   * Data-last. Keeping the screen count through closure.
   *
   * **Example** (Keeping the screen count through closure)
   *
   * ```ts
   * import { closing } from "@inventory/catalog-web/Draft/DraftPictures.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Picture } from "@inventory/catalog-web/Draft/values/Picture.value"
   *
   * const picture = Picture.make({ revision: 4, decisions: {} })
   *
   * closing(picture)(State.make({ screens: 2 })).state.screens // => 2
   * ```
   */
  (picture: Picture): (draft: State) => Stepped
} = dual(2, (draft: State, picture: Picture): Stepped => {
  const alive = O.map(waiting(State.make({ ...draft, ended: false })), decisionsIn)
  const ended = startAgain(draft)
  // The save that is out becomes a stray. Each of its rows is named here, or stands under a later decision of hers that
  // is, but one the picture holds as sent: that one is owed its answer.
  const strays = O.match(draft.flight, {
    onNone: () => ended.strays,
    onSome: (flight): State["strays"] => ({
      ...ended.strays,
      [flight.id]: Stray.make({
        rows: flight.rows,
        owed: A.filter(
          R.keys(flight.rows),
          (rowId) =>
            O.isNone(latest(draft, rowId)) &&
            O.exists(R.get(flight.rows, rowId), (sent) => sameDecision(R.get(picture.decisions, rowId), sent.decision))
        ),
        closedAt: picture.revision
      })
    })
  })
  return Stepped.make({
    state: {
      ...ended,
      strays,
      onScreen: draft.onScreen,
      screens: draft.screens,
      leftOver: leaving(
        draft,
        O.flatMap(alive, (named) => againstImport(named, picture.decisions))
      ),
      saidByClose: joined([draft.saidByClose, O.flatMap(alive, (named) => saidByImport(named, picture.decisions))]),
      ended: true,
      endedOn: picture.decisions
    },
    intents: [Intent.cases.Restart.make({ announce: false })]
  })
})

/** A picture of an import that can still be decided: the draft follows it. */
const following: {
  (picture: Picture, takenBack: ReadonlyArray<TakenBackAt>): (draft: State) => Stepped
  (draft: State, picture: Picture, takenBack: ReadonlyArray<TakenBackAt>): Stepped
} = dual(3, (draft: State, picture: Picture, takenBack: ReadonlyArray<TakenBackAt>): Stepped =>
  O.match(draft.held, {
    // The first picture seen is where the region starts.
    onNone: () => {
      const landed = O.filter(draft.landed, (rows) => rows.at > picture.revision)
      const after = State.make({ ...draft, held: O.some(picture), landed })
      return only({ ...after, typed: typedSkus(known(after)) })
    },
    onSome: (held) => {
      // An earlier answer that arrives late never replaces a later one.
      if (picture.revision < held.revision) return only(draft)
      // The same revision said differently: the server's word stands. The picture held was moved on by the
      // person's own save, and that save changed nothing the server did not already have from someone else.
      if (picture.revision === held.revision && Eq.equals(picture.decisions, held.decisions)) return only(draft)
      const after = lined({
        // Somebody may have decided a row that waits: it goes over what it was pressed on, and nothing else.
        ...noneLiveSince(draft),
        held: O.some(picture),
        // The person's saved rows are in a picture of their revision or later.
        landed: O.filter(draft.landed, (rows) => rows.at > picture.revision)
      })
      const apart = R.keys(changesBetween({ before: shown(draft), after: shown(after) }))
      // The rows the matches of this jump took back: a change to one of them is theirs, said as taken back. Any other
      // row the jump changed is somebody else's, and said so.
      const explained = A.flatMap(takenBack, (taken): ReadonlyArray<string> =>
        taken.revision > held.revision && taken.revision <= picture.revision ? taken.rows : []
      )
      return restarting({
        before: draft,
        after:
          // A confirm held back already: this is the newer picture, read, with the rows it decides otherwise.
          O.isSome(draft.heldBack)
            ? reached(after)
            : draft.confirm === ConfirmPhase.Enum.Waiting
              ? A.isReadonlyArrayNonEmpty(apart)
                ? // A newer picture from elsewhere holds the confirm back: it is the newer picture, read.
                  holdingBack(after, { until: picture.revision, accepts: [], said: O.none() })
                : // Nothing shown changed: it may be the picture the person's own save leaves. Its answer tells.
                  { ...after, seenWhileWaiting: O.some(picture.revision) }
              : after,
        announce: !draft.matching && A.some(apart, (rowId) => !A.contains(explained, rowId))
      })
    }
  })
)

/**
 * Reconcile an incoming review snapshot with decisions already acknowledged by the server.
 *
 * @category combinators
 */
export const arriving: {
  /**
   * Data-first. Holding the first open picture at its revision.
   *
   * **Example** (Holding the first open picture at its revision)
   *
   * ```ts
   * import { arriving } from "@inventory/catalog-web/Draft/DraftPictures.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const event = Message.cases.ViewArrived.make({ revision: 4, decisions: {}, open: true, confirms: 0, waiting: false, matches: [], takenBack: [] })
   * import * as O from "effect/Option"
   *
   * O.map(arriving(State.make({}), event).state.held, (picture) => picture.revision) // => O.some(4)
   * ```
   */
  (draft: State, event: Message.ViewArrived): Stepped
  /**
   * Data-last. Closing a draft when the picture reports a closed import.
   *
   * **Example** (Closing a draft when the picture reports a closed import)
   *
   * ```ts
   * import { arriving } from "@inventory/catalog-web/Draft/DraftPictures.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * const event = Message.cases.ViewArrived.make({ revision: 4, decisions: {}, open: true, confirms: 0, waiting: false, matches: [], takenBack: [] })
   * import * as O from "effect/Option"
   *
   * const closed = Message.cases.ViewArrived.make({ ...event, open: false })
   * arriving(closed)(State.make({})).state.ended // => true
   * ```
   */
  (event: Message.ViewArrived): (draft: State) => Stepped
} = dual(2, (draft: State, event: Message.ViewArrived): Stepped => {
  const { confirms, decisions, revision } = event
  const picture = Picture.make({ revision, decisions })
  // A picture older than what an answer has said already is late: the import was opened again since, or it says
  // nothing new.
  const knownAt = Math.max(heldAt(draft), O.match(draft.landed, { onNone: () => 0, onSome: (landed) => landed.at }))
  if (!event.open && revision < knownAt) return only(draft)
  // The confirm that is out is this screen's own: its answer says whether it is the one that closed the import.
  if (!event.open) {
    return draft.confirm === ConfirmPhase.Enum.Out
      ? only(State.make({ ...draft, closedSeen: O.some(picture), confirms: O.some(confirms) }))
      : closing(draft, picture)
  }
  // Open again after it had ended (reopened to review again): what was left over is said now, unless the result has
  // named it already, and is not sent into the reopened import.
  const reopened: State = draft.ended
    ? State.make({ ...draft, ended: false, endedOn: {}, leftOver: O.none(), saidByClose: O.none() })
    : draft
  // What the closed picture already said of hers, and the reopened import says otherwise, is named with it: had that
  // picture not come first, it would be named as outlived below. A closed picture that arrives late then decides
  // nothing of what is said to her.
  const unnamed = draft.ended
    ? joined([draft.leftOver, O.flatMap(draft.saidByClose, (named) => againstImport(named, decisions))])
    : O.none<Named>()
  // The import was confirmed since the person's decisions were made, and opened again: they were not part of that
  // confirm, and are not sent into the reopened import. They are named, each line whole, and let go.
  const confirmedSince = O.exists(reopened.confirms, (before) => confirms > before)
  const { lines, unsent: rows } = reopened
  const outlived = confirmedSince
    ? againstImport(decisionsIn(Waiting.make({ rows, lines, confirms: O.none(), leftOver: O.none() })), decisions)
    : O.none<Named>()
  const isAnswer = event.waiting !== true
  // Naming decisions after a confirm lets them go, but an earlier send may still have stored them after that
  // confirm. Keep what those sends may have written, so the next decision never calls this tab's own write theirs.
  const remembered = confirmedSince
    ? editing(reopened, (book) => {
        for (const [rowId, side] of [
          ...R.toEntries(rows),
          ...A.flatMap(R.toEntries(lines), ([rowId, line]) =>
            A.map(line.sides, (side): readonly [string, Side] => [rowId, side])
          )
        ]) {
          if (!side.here) continue
          book.sentBefore[rowId] = A.takeRight(
            eachDecision([
              ...O.match(R.get(book.sentBefore, rowId), { onNone: A.empty, onSome: identity }),
              ...side.seen
            ]),
            overBound
          )
        }
      })
    : reopened
  const followed: State = {
    ...remembered,
    ...(confirmedSince ? { unsent: {}, lines: {} } : {}),
    confirms: O.some(confirms),
    matches: A.dedupe([...reopened.matches, ...event.matches]),
    takenBack: event.takenBack,
    waitsForPicture: reopened.waitsForPicture && !(isAnswer && revision >= heldAt(reopened)),
    // A closed picture seen while the confirm was out, and since outdated by this open one (the import was opened
    // again): the confirm's answer no longer ends the draft on it.
    closedSeen: O.filter(reopened.closedSeen, (seen) => seen.revision > revision)
  }
  const named: ReadonlyArray<Intent> = A.map(A.getSomes([unnamed, outlived]), (what) =>
    Intent.cases.Say.make({ what: Said.cases.Outlived.make(what) })
  )
  const arrived = then(Stepped.make({ state: followed, intents: named }), (now) =>
    following(now, picture, event.takenBack)
  )
  // An answer of the server's: it can be reached, so what waits goes. The view the tab holds, given while it is asked
  // anew, is no answer: the one that is out brings it.
  return isAnswer ? then(arrived, sending) : arrived
})
