/**
 * What each event does to a draft, dispatched by the machine’s `update`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { only, sameDecision, thenStep as then } from "./Draft.rules.ts"
import { confirming, holdingBack } from "./DraftConfirm.rules.ts"
import {
  changeLatest,
  decidedAgain,
  editing,
  holdsNothing,
  knownOf,
  latest,
  noneLive,
  putLine,
  shown,
  sidesOf
} from "./DraftHolds.rules.ts"
import { withSides } from "./DraftLines.rules.ts"
import { partsNamed } from "./DraftParts.rules.ts"
import { arriving, closing, letGo } from "./DraftPictures.rules.ts"
import { deciding, picking, takingUpAll } from "./DraftPresses.rules.ts"
import { answering, answeringStray, failing, withoutSentParts } from "./DraftSaves.rules.ts"
import { landingUnknown, notLanded, outWith, sending, withoutStray } from "./DraftSends.rules.ts"
import { ConfirmPhase } from "./values/ConfirmPhase.value.ts"
import { Intent } from "./values/Intent.value.ts"
import { Message } from "./values/Message.value.ts"
import { Picture } from "./values/Picture.value.ts"
import { Said } from "./values/Said.value.ts"
import type { Sides } from "./values/Side.value.ts"
import { Side } from "./values/Side.value.ts"
import { State } from "./values/State.value.ts"
import { Stepped } from "./values/Stepped.value.ts"

/** How a confirm that was not made ends: where its rows go back to, and the step from there. */
type NotConfirmedBy = {
  readonly back: {
    (rows: Sides): (draft: State) => State
    (draft: State, rows: Sides): State
  }
  readonly next: {
    (rows: Sides): (back: State) => Stepped
    (back: State, rows: Sides): Stepped
  }
}

/** The confirm of this id was not made: its rows go back, and the draft ends where a picture said so meanwhile. */
const notConfirmed: {
  (draft: State, id: number, by: NotConfirmedBy): Stepped
  (id: number, by: NotConfirmedBy): (draft: State) => Stepped
} = dual(3, (draft: State, id: number, by: NotConfirmedBy): Stepped =>
  O.match(outWith(draft, id), {
    onNone: () => only(withoutStray(draft, id)),
    onSome: (rows) => {
      const back: State = { ...by.back(draft, rows), confirm: ConfirmPhase.Enum.Idle }
      return O.match(draft.closedSeen, { onNone: () => by.next(back, rows), onSome: (seen) => closing(back, seen) })
    }
  })
)

/**
 * Apply one draft event and return the new state and the work it requests.
 *
 * @category combinators
 */
export const transition: {
  /**
   * Data-first. Marking the draft while a match is in progress.
   *
   * **Example** (Marking the draft while a match is in progress)
   *
   * ```ts
   * import { transition } from "@inventory/catalog-web/Draft/DraftTransition.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * transition(State.make({}), Message.cases.MatchStarted.make({})).state.matching // => true
   * ```
   */
  (draft: State, event: Message): Stepped
  /**
   * Data-last. Clearing the matching flag when the match finishes.
   *
   * **Example** (Clearing the matching flag when the match finishes)
   *
   * ```ts
   * import { transition } from "@inventory/catalog-web/Draft/DraftTransition.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Message } from "@inventory/catalog-web/Draft/values/Message.value"
   *
   * transition(Message.cases.MatchEnded.make({}))(State.make({ matching: true })).state.matching // => false
   * ```
   */
  (event: Message): (draft: State) => Stepped
} = dual(2, (draft: State, event: Message): Stepped =>
  Message.match(event, {
    // What this browser kept from before a reload comes back as it was. Nothing is sent here: the picture the step
    // finds arrives next, and says whether the import can still be decided.
    Opened: ({ kept }) => {
      const opened: State = State.make({ ...draft, onScreen: true, screens: draft.screens + 1 })
      if (!holdsNothing(opened) || O.isNone(kept)) return only(opened)
      const { confirms, leftOver, lines, rows } = kept.value
      return only(
        O.isSome(leftOver) ? { ...opened, leftOver, ended: true } : { ...opened, unsent: rows, lines, confirms }
      )
    },
    // Another step that follows the draft is still drawn (it was drawn before this one was told it had left): the draft
    // stays on screen, holding what it holds.
    Left: () =>
      draft.screens > 1
        ? only({ ...draft, screens: draft.screens - 1 })
        : only(letGo(State.make({ ...draft, onScreen: false, screens: 0, matching: false }))),
    TakenUp: ({ here, kept }) => takingUpAll(draft, kept, here === true),
    LeftOverNamed: () => only(draft.ended ? State.make({ ...draft, leftOver: O.none() }) : draft),
    MatchStarted: () => only(State.make({ ...draft, matching: true })),
    MatchEnded: () => only(State.make({ ...draft, matching: false })),
    // The person's rows, the latest over the earliest; sent at once unless a save is out, with whatever waits.
    Decided: ({ changes }) =>
      sending(
        editing(decidedAgain(State.make({ ...draft, leftOver: O.none() }), R.keys(changes)), (book) => {
          for (const [rowId, decision] of R.toEntries(changes)) deciding(draft, book, rowId, decision)
        })
      ),
    // Lines are drawn over a picture: before one is held, a row's own waiting decision is not on its line yet, and a
    // pick would drop it unseen.
    Settled: ({ picks }) =>
      O.isNone(draft.held)
        ? only(draft)
        : sending(
            editing(
              decidedAgain(
                draft,
                A.map(picks, (pick) => pick.rowId)
              ),
              (book) => {
                for (const pick of picks) picking(draft, book, pick)
              }
            )
          ),
    SaveAgain: () => sending(draft),
    SaveFailed: ({ id }) => failing(draft, id, Said.cases.NotSaved.make({})),
    // Nobody signed in: the rows wait as after a failure, and are sent once a save is taken again.
    SaveSignedOut: ({ id }) => failing(draft, id, Said.cases.SignedOut.make({})),
    // The screen goes back to the decisions the server holds, and the import is asked again. The rows the refused save
    // carried stay on their lines with the server's sentence (beside a closed tab's where one is alive: "Keep both, she
    // picks", Benjamin, 2026-11-21), unless decided again since. The rows behind it, never sent, still wait.
    SaveRefused: ({ id, reason }) =>
      O.match(outWith(draft, id), {
        onNone: () => only(withoutStray(draft, id)),
        onSome: (rows): Stepped =>
          Stepped.make({
            state: {
              ...editing(noneLive(State.make({ ...draft, flight: O.none() })), (book) => {
                for (const [rowId, sent] of R.toEntries(rows)) {
                  if (O.isSome(latest(book, rowId))) continue
                  const refused: Side = { ...sent, live: false, refused: O.some(reason) }
                  // The server's word is the newest of the same decision: refused, whichever tab also had it.
                  putLine(
                    book,
                    rowId,
                    A.map(withSides([refused], sidesOf(book, rowId)), (side) =>
                      sameDecision(side.decision, refused.decision)
                        ? Side.make({ ...side, refused: refused.refused })
                        : side
                    )
                  )
                }
              }),
              confirm: ConfirmPhase.Enum.Idle
            },
            intents: [Intent.cases.Say.make({ what: Said.cases.Refused.make({ reason }) }), Intent.cases.Ask.make({})]
          })
      }),
    SaveAnswered: (answer) =>
      O.match(outWith(draft, answer.id), {
        onNone: () => answeringStray(draft, answer),
        onSome: (sent) => answering(draft, sent, answer)
      }),
    ConfirmPressed: () => {
      // While the newer picture is being read after a confirm that was not made, the button waits for it.
      if (
        draft.confirm !== ConfirmPhase.Enum.Idle ||
        O.isNone(draft.held) ||
        O.exists(draft.heldBack, (why) => !why.read)
      ) {
        return only(draft)
      }
      const pressed: State = State.make({ ...draft, heldBack: O.none(), pressedOn: shown(draft) })
      // A line asks: said at once, whatever is out.
      if (!R.isEmptyReadonlyRecord(pressed.lines)) return confirming(pressed)
      // Their own save is out: the confirm waits for its answer, and goes on the picture that save leaves.
      if (O.isSome(pressed.flight)) return only({ ...pressed, confirm: ConfirmPhase.Enum.Waiting })
      // The picture held is known to be behind (somebody else saved before the person's last save): the newer one
      // is asked for, and the confirm waits for the person to have seen it.
      if (O.isSome(pressed.landed)) {
        return Stepped.make({
          state: holdingBack(pressed, { until: pressed.landed.value.at, accepts: [], said: O.none() }),
          intents: [Intent.cases.Ask.make({})]
        })
      }
      return confirming(pressed)
    },
    // The draft ends on the picture the confirm answered with: rows the person decided while it was out were not part
    // of it, and the result names them; the rows it carried are in that picture, and are not.
    ConfirmDone: ({ decisions, id, revision }) =>
      O.isNone(outWith(draft, id))
        ? only(withoutStray(draft, id))
        : closing(
            State.make({ ...draft, confirm: ConfirmPhase.Enum.Idle, flight: O.none() }),
            Picture.make({ revision, decisions })
          ),
    // Nothing was written. The newer picture is asked for, and the person's rows are saved as any decision is.
    ConfirmMoved: ({ id, revision, reason }) =>
      notConfirmed(draft, id, {
        back: notLanded,
        // The server is past the revision the confirm named: the newer picture is one after it, at least. Still at
        // that revision, the import did not change but a stored item the confirm compares with did: there is no newer
        // picture to wait for, the server's words name the item, and the import asked again shows it as it is now.
        next: dual(2, (back: State, _rows: Sides): Stepped =>
          then(
            sending(
              holdingBack(
                back,
                revision > draft.confirmOn
                  ? { until: draft.confirmOn + 1, accepts: [], said: O.none() }
                  : { until: draft.confirmOn, accepts: [], said: O.some(reason) }
              )
            ),
            (after) =>
              Stepped.make({
                state: after,
                intents: [Intent.cases.Ask.make({})]
              })
          )
        )
      }),
    // Refused for another reason than a moved draft (the import is closed), or the answer was lost on its way back:
    // what was written is not known. Nothing is sent and nothing offered as a save: the import is asked for, and a
    // closed picture names what it does not hold; an open one has the rows sent.
    ConfirmFailed: ({ id }) =>
      notConfirmed(draft, id, {
        back: landingUnknown,
        next: dual(2, (back: State, _rows: Sides): Stepped =>
          Stepped.make({ state: { ...back, waitsForPicture: true }, intents: [Intent.cases.Ask.make({})] })
        )
      }),
    // Nothing was written. The accepts are taken out of the rows the confirm carried, which are then saved as any
    // decision is (a row left with only what the server holds is not sent); the person is told which, and confirms
    // again. The server checked the revision first: it is the one the confirm named, so nothing newer is to be read.
    ConfirmStale: ({ accepts, id }) =>
      notConfirmed(draft, id, {
        back: notLanded,
        next: dual(2, (back: State, rows: Sides): Stepped => {
          const gone = partsNamed(accepts)
          const stripped = editing(back, (book) => {
            for (const [rowId, sent] of R.toEntries(rows)) {
              const isGone = gone(rowId)
              changeLatest(book, rowId, (side) => {
                const left = withoutSentParts({ side, sent, gone: isGone, judgedAt: 0 })
                const emptied =
                  !Eq.equals(left.decision, side.decision) && sameDecision(left.decision, knownOf(back, rowId))
                return emptied ? O.none() : O.some(left)
              })
            }
          })
          return then(sending(holdingBack(stripped, { until: draft.confirmOn, accepts, said: O.none() })), (after) =>
            Stepped.make({
              state: after,
              intents: [
                Intent.cases.Say.make({ what: Said.cases.AcceptsTakenBack.make({ accepts }) }),
                Intent.cases.Ask.make({})
              ]
            })
          )
        })
      }),
    ViewArrived: (event) => arriving(draft, event)
  })
)
