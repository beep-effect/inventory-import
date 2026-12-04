/**
 * The draft's shapes keep their names and descriptions byte for byte when their files move (goals/ui-grammar, step
 * 12): the lines above the review, what this browser keeps of the waiting rows, and the queue of review acts. What
 * each keeps on disk is held by `StoredWaiting.test.ts` and `ReviewActStorage.test.ts`; this holds the rest, and the
 * draft's own parts, which left `Draft.state.ts` for `Draft/values/` in pull request G.
 */
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { ReviewQueueNotKept } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { QueuedActRefused } from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"
import { ConfirmPhase } from "@inventory/catalog-web/Draft/values/ConfirmPhase.value"
import { Flight } from "@inventory/catalog-web/Draft/values/Flight.value"
import { HeldBack } from "@inventory/catalog-web/Draft/values/HeldBack.value"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
import { LineAction } from "@inventory/catalog-web/Draft/values/LineAction.value"
import { LineGroup } from "@inventory/catalog-web/Draft/values/LineGroup.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { LinesAction } from "@inventory/catalog-web/Draft/values/LinesAction.value"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
import { OlderClosed } from "@inventory/catalog-web/Draft/values/OlderClosed.value"
import { OlderHeld } from "@inventory/catalog-web/Draft/values/OlderHeld.value"
import { Outcome } from "@inventory/catalog-web/Draft/values/Outcome.value"
import { Picture } from "@inventory/catalog-web/Draft/values/Picture.value"
import { QueuedCommand } from "@inventory/catalog-web/Draft/values/QueuedCommand.value"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { Retry, RetryDrop, RetryHold, RetryKind, RetrySend } from "@inventory/catalog-web/Draft/values/Retry.value"
import {
  ActHeld,
  ActNotSaved,
  ActSent,
  ActWaiting,
  ReviewActEntry,
  ReviewActState
} from "@inventory/catalog-web/Draft/values/ReviewActEntry.value"
import { ReviewActSend } from "@inventory/catalog-web/Draft/values/ReviewActSend.value"
import { Said } from "@inventory/catalog-web/Draft/values/Said.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Stepped } from "@inventory/catalog-web/Draft/values/Stepped.value"
import { StoredLine } from "@inventory/catalog-web/Draft/values/StoredLine.value"
import { StoredReviewQueue } from "@inventory/catalog-web/Draft/values/StoredReviewQueue.value"
import { StoredSide } from "@inventory/catalog-web/Draft/values/StoredSide.value"
import { StoredWaiting } from "@inventory/catalog-web/Draft/values/StoredWaiting.value"
import { Stray } from "@inventory/catalog-web/Draft/values/Stray.value"
import { TakenBackAt } from "@inventory/catalog-web/Draft/values/TakenBackAt.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
import { WaitingEntry } from "@inventory/catalog-web/Draft/values/WaitingEntry.value"

/** A schema's name and description, as its annotations say them. */
const said = (schema: S.Top): { readonly identifier: string | undefined; readonly description: string | undefined } => {
  const annotations = S.resolveAnnotations(schema)
  return { identifier: annotations?.identifier, description: annotations?.description }
}

describe("the draft's shapes", () => {
  it("the lines above the review keep their names and descriptions", () => {
    expect(said(LineAction)).toEqual({
      identifier: "@inventory/catalog-web/LineAction",
      description: "The choice and button label for one decision line"
    })
    expect(said(LinesAction)).toEqual({
      identifier: "@inventory/catalog-web/LinesAction",
      description: "A button label and the picks that settle multiple decision lines"
    })
    expect(said(LineGroup)).toEqual({
      identifier: "@inventory/catalog-web/LineGroup",
      description: "Decision lines that ask the same question and their bulk choices"
    })
    expect(said(LineGroup.fields.asked)).toEqual({
      identifier: "@inventory/catalog-web/Asked",
      description: "The question a group of decision lines asks"
    })
  })

  it.effect(
    "a group of lines keeps its encoded shape",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const dismiss = LineAction.make({ keep: Keep.cases.Theirs.make({}), label: "Dismiss" })
      const group = LineGroup.make({
        asked: "Refused",
        lines: [{ rowId: "row-12", text: "Row 12: x", actions: [dismiss] }],
        all: [
          LinesAction.make({
            label: "Dismiss for all 2",
            picks: [LinePick.make({ rowId: "row-12", keep: Keep.cases.Theirs.make({}) })]
          })
        ]
      })
      const text = yield* S.encodeEffect(S.fromJsonString(LineGroup))(group)
      expect(text).toBe(
        '{"asked":"Refused","lines":[{"rowId":"row-12","text":"Row 12: x","actions":[{"keep":{"_tag":"Theirs"},"label":"Dismiss"}]}],"all":[{"label":"Dismiss for all 2","picks":[{"rowId":"row-12","keep":{"_tag":"Theirs"}}]}]}'
      )
    })
  )

  it("the draft's parts keep their names and descriptions", () => {
    expect(said(Picture).description).toBe("A snapshot of the server decisions and the revision they belong to")
    expect(said(Side).description).toBe("One decision of the person's that the server is not known to hold")
    expect(said(Line).description).toBe("The decisions still alive for a row and any comparison with the server")
    expect(said(Keep).description).toBe("Which of a row’s competing decisions the person chose")
    expect(said(LinePick).description).toBe("One choice for one row’s decision line")
    expect(said(Named).description).toBe(
      "The person's decisions to name, with other sides and the decisions held by the import"
    )
    expect(said(Waiting).description).toBe("The unsent decisions and unresolved lines kept by this tab")
    expect(said(Flight).description).toBe("A request in flight and the rows it carries")
    expect(said(Stray).description).toBe("A save that stopped being awaited and the rows it still owes")
    expect(said(HeldBack).description).toBe("A confirm held until its newer picture has been read")
    expect(said(TakenBackAt).description).toBe("The match revision and rows whose decisions it took back")
    expect(said(MemberRef).description).toBe("A member of one organization, whom records in this browser are kept for")
    expect(said(ConfirmPhase)).toEqual({
      identifier: "@inventory/catalog-web/ConfirmPhase",
      description: "No confirm, waiting for a save, or a confirm sent to the server"
    })
    expect(said(Said).description).toBe("What a draft transition tells the person")
    expect([
      said(DraftState.State).identifier,
      said(DraftState.Message).identifier,
      said(DraftState.Intent).identifier,
      said(Stepped).identifier
    ]).toEqual([
      "@inventory/catalog-web/State",
      "@inventory/catalog-web/Message",
      "@inventory/catalog-web/Intent",
      "@inventory/catalog-web/Stepped"
    ])
    expect(said(DraftState.State).description).toBe("The catalog review draft on one screen")
    expect(said(DraftState.Message).description).toBe("An event received by the review draft")
    expect(said(DraftState.Intent).description).toBe("Work a draft transition asks its caller to perform")
    expect(said(Stepped).description).toBe("A draft after one step of the machine, and what is to be done about it")
  })

  it.effect(
    "an unrelated save failure encodes the initial state and an empty intent list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const reply = DraftState.update(DraftState.initial, DraftState.Message.cases.SaveFailed.make({ id: 7 }))
      const initial = yield* S.encodeEffect(DraftState.State)(DraftState.initial)
      const encoded = yield* S.encodeEffect(Stepped)(reply)
      expect(encoded).toEqual({ state: initial, intents: [] })
      expect(Stepped.make({ state: DraftState.initial }).intents).toEqual([])
    })
  )

  it.effect(
    "a draft keeps its encoded fields, in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const draft = yield* S.encodeEffect(DraftState.State)(DraftState.initial)
      expect(R.keys(draft)).toEqual([
        "held",
        "landed",
        "flight",
        "lastId",
        "strays",
        "unsent",
        "lines",
        "matches",
        "takenBack",
        "waitsForPicture",
        "confirms",
        "seenWhileWaiting",
        "epoch",
        "matching",
        "typed",
        "onScreen",
        "screens",
        "confirm",
        "heldBack",
        "stopped",
        "pressedOn",
        "heldUntil",
        "confirmOn",
        "leftOver",
        "closedSeen",
        "ended",
        "endedOn",
        "saidByClose",
        "sentBefore"
      ])
      const side = yield* S.encodeEffect(Side)(
        Side.make({ decision: O.none(), madeOn: 3, here: true, overtaken: false, refused: O.none() })
      )
      expect(R.keys(side)).toEqual(["decision", "madeOn", "dates", "seen", "live", "here", "overtaken", "refused"])
    })
  )

  it("what this browser keeps of the waiting rows keeps its descriptions", () => {
    expect(said(StoredSide).description).toBe(
      "One decision of a row of the person's the server has not taken, as this browser keeps it"
    )
    expect(said(StoredLine).description).toBe("One row's line above the review, as this browser keeps it")
    expect(said(OlderClosed).description).toBe("A closed tab's decision on a row's line, as an older page kept it")
    expect(said(OlderHeld).description).toBe("One of the person's rows on hold, as an older page kept it")
    expect(said(WaitingEntry).description).toBe(
      "One import's waiting rows as this browser keeps them, current and older forms"
    )
    expect(said(StoredWaiting).description).toBe(
      "One import's waiting rows as this browser keeps them; none is no entry"
    )
  })

  it("the queue of review acts keeps its names and descriptions", () => {
    expect(said(QueuedCommand)).toEqual({
      identifier: "@inventory/catalog-web/QueuedCommand",
      description: "The model command carried by a queued review press"
    })
    expect(said(QueuedReviewAct).description).toBe("A review act with its original command id and model input")
    expect(said(ReviewActState).description).toBe("The progress of a review act through its tab's queue")
    expect(said(ActWaiting).description).toBe("A review act waiting its turn to be sent")
    expect(said(ActSent).description).toBe("A review act sent to the model, its answer not yet back")
    expect(said(ActHeld).description).toBe("A review act the model holds for a choice")
    expect(said(ActNotSaved).description).toBe("A review act the model could not save")
    expect(said(ReviewActEntry).description).toBe("One entry of the tab's review queue")
    expect(said(StoredReviewQueue).description).toBe("A tab's staged review acts in order, or no saved entry")
    expect(said(ReviewActSend)).toEqual({
      identifier: "@inventory/catalog-web/ReviewActSend",
      description: "A claimed act and the queue with that act marked sent"
    })
    expect(said(ReviewQueueNotKept)).toEqual({
      identifier: "@inventory/catalog-web/ReviewQueueNotKept",
      description: "The browser refused to save a review act before sending it"
    })
    expect(said(QueuedActRefused)).toEqual({
      identifier: "@inventory/catalog-web/QueuedActRefused",
      description: "A refused review act and its queue disposition"
    })
    expect(said(Outcome).description).toBe("The queue's disposition for a review command refusal")
    expect(said(RetryKind).description).toBe("Keep the act held, drop it, or send it again")
    expect(said(RetryHold).description).toBe("The act stays held")
    expect(said(RetryDrop).description).toBe("The act was superseded and leaves the queue")
    expect(said(RetrySend).description).toBe("A command to send against the newer read")
    expect(said(Retry).description).toBe("What a retry does with a held act")
  })

  it.effect(
    "the queue codec keeps a held act without a refusal, a refusal, and none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = S.fromJsonString(StoredReviewQueue)
      const act =
        '{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":{"_tag":"UndoGroup","importId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60","step":"one-group","undo":2,"opening":1,"seen":3}}'
      const older = `[{"act":${act},"state":"Held"},{"act":${act},"state":"NotSaved"}]`
      const olderAgain = yield* S.decodeEffect(text)(older).pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(olderAgain).toBe(older)
      const refused = `[{"act":${act},"refusal":{"_tag":"QueuedActRefused","outcome":"Held","rejection":{"_tag":"X"}},"state":"Held"}]`
      const refusedAgain = yield* S.decodeEffect(text)(refused).pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(refusedAgain).toBe(refused)
      const none = yield* S.decodeEffect(text)("null").pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(none).toBe("null")
    })
  )
})
