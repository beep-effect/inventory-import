/**
 * The draft's shapes keep their names and descriptions byte for byte when their files move (goals/ui-grammar, step
 * 12): the lines above the review, what this browser keeps of the waiting rows, and the queue of review acts. What
 * each keeps on disk is held by `StoredWaiting.test.ts` and `ReviewActStorage.test.ts`; this holds the rest.
 */
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as DraftState from "@inventory/catalog-web/Draft.state"
import { ReviewQueueNotKept } from "@inventory/catalog-web/Draft/ReviewActStorage.rules"
import { QueuedActRefused } from "@inventory/catalog-web/Draft/SendQueuedReviewAct.rules"

import { LineAction } from "../../src/Draft/values/LineAction.value.ts"
import { LineGroup } from "../../src/Draft/values/LineGroup.value.ts"
import { LinesAction } from "../../src/Draft/values/LinesAction.value.ts"
import { OlderClosed } from "../../src/Draft/values/OlderClosed.value.ts"
import { OlderHeld } from "../../src/Draft/values/OlderHeld.value.ts"
import { Outcome } from "../../src/Draft/values/Outcome.value.ts"
import { QueuedCommand } from "../../src/Draft/values/QueuedCommand.value.ts"
import { QueuedReviewAct } from "../../src/Draft/values/QueuedReviewAct.value.ts"
import { Retry, RetryDrop, RetryHold, RetryKind, RetrySend } from "../../src/Draft/values/Retry.value.ts"
import {
  ActHeld,
  ActNotSaved,
  ActSent,
  ActWaiting,
  ReviewActEntry,
  ReviewActState
} from "../../src/Draft/values/ReviewActEntry.value.ts"
import { ReviewActSend } from "../../src/Draft/values/ReviewActSend.value.ts"
import { StoredLine } from "../../src/Draft/values/StoredLine.value.ts"
import { StoredReviewQueue } from "../../src/Draft/values/StoredReviewQueue.value.ts"
import { StoredSide } from "../../src/Draft/values/StoredSide.value.ts"
import { StoredWaiting } from "../../src/Draft/values/StoredWaiting.value.ts"
import { WaitingEntry } from "../../src/Draft/values/WaitingEntry.value.ts"

/** A schema's name and description, as its annotations say them. */
const said = (schema: S.Top): { readonly identifier: string | undefined; readonly description: string | undefined } => {
  const annotations = S.resolveAnnotations(schema)
  return { identifier: annotations?.identifier, description: annotations?.description }
}

describe("the draft's shapes", () => {
  it("the lines above the review keep their names and descriptions", () => {
    expect(said(LineAction)).toEqual({
      identifier: "LineAction",
      description: "The choice and button label for one decision line"
    })
    expect(said(LinesAction)).toEqual({
      identifier: "LinesAction",
      description: "A button label and the picks that settle multiple decision lines"
    })
    expect(said(LineGroup)).toEqual({
      identifier: "LineGroup",
      description: "Decision lines that ask the same question and their bulk choices"
    })
    expect(said(LineGroup.fields.asked)).toEqual({
      identifier: "Asked",
      description: "The question a group of decision lines asks"
    })
  })

  it.effect(
    "a group of lines keeps its encoded shape",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const dismiss = LineAction.make({ keep: DraftState.Keep.cases.Theirs.make({}), label: "Dismiss" })
      const group = LineGroup.make({
        asked: "refused",
        lines: [{ rowId: "row-12", text: "Row 12: x", actions: [dismiss] }],
        all: [
          LinesAction.make({
            label: "Dismiss for all 2",
            picks: [DraftState.LinePick.make({ rowId: "row-12", keep: DraftState.Keep.cases.Theirs.make({}) })]
          })
        ]
      })
      const text = yield* S.encodeEffect(S.fromJsonString(LineGroup))(group)
      expect(text).toBe(
        '{"asked":"refused","lines":[{"rowId":"row-12","text":"Row 12: x","actions":[{"keep":{"_tag":"Theirs"},"label":"Dismiss"}]}],"all":[{"label":"Dismiss for all 2","picks":[{"rowId":"row-12","keep":{"_tag":"Theirs"}}]}]}'
      )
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
    expect(said(QueuedCommand)).toEqual({ identifier: undefined, description: undefined })
    expect(said(QueuedReviewAct).description).toBe("A review act with its original command id and model input")
    expect(said(ReviewActState).description).toBe("The progress of a review act through its tab's queue")
    expect(said(ActWaiting).description).toBe("A review act waiting its turn to be sent")
    expect(said(ActSent).description).toBe("A review act sent to the model, its answer not yet back")
    expect(said(ActHeld).description).toBe("A review act the model holds for a choice")
    expect(said(ActNotSaved).description).toBe("A review act the model could not save")
    expect(said(ReviewActEntry).description).toBe("One entry of the tab's review queue")
    expect(said(StoredReviewQueue).description).toBe("A tab's staged review acts in order, or no saved entry")
    expect(said(ReviewActSend)).toEqual({
      identifier: "ReviewActSend",
      description: "A claimed act and the queue with that act marked sent"
    })
    expect(said(ReviewQueueNotKept)).toEqual({
      identifier: "ReviewQueueNotKept",
      description: "The browser refused to save a review act before sending it"
    })
    expect(said(QueuedActRefused)).toEqual({
      identifier: "QueuedActRefused",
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
    "the queue of review acts keeps an older held act, a refusal, and none, as this browser kept them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = S.fromJsonString(StoredReviewQueue)
      const act =
        '{"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61","command":{"_tag":"UndoGroup","importId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60","step":"one-group","undo":2,"opening":1,"seen":3}}'
      const older = `[{"act":${act},"state":"held"},{"act":${act},"state":"notSaved"}]`
      const olderAgain = yield* S.decodeEffect(text)(older).pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(olderAgain).toBe(older)
      const refused = `[{"act":${act},"refusal":{"_tag":"QueuedActRefused","outcome":"Held","rejection":{"_tag":"X"}},"state":"held"}]`
      const refusedAgain = yield* S.decodeEffect(text)(refused).pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(refusedAgain).toBe(refused)
      const none = yield* S.decodeEffect(text)("null").pipe(Effect.flatMap(S.encodeEffect(text)))
      expect(none).toBe("null")
    })
  )
})
