/**
 * A Review step press becomes the model's own command using the place the person acted on.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { ActionNotice, noActionNotice } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { reviewNoticeFromText } from "@inventory/catalog-web/Draft/ReviewHistoryAct.rules"
import { queueReviewPress } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { storedChoice } from "@inventory/catalog-web/Review/ImportReview.data"
import { RequestId } from "@inventory/kernel/Ids"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { decodeActionNotice } from "@inventory/review/Draft/values/HistoryStep.value"
import { Patch } from "@inventory/review/Draft/values/Patch.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

const at = {
  importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60"),
  commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
  opening: 2,
  madeOn: 4,
  seen: 9,
  sawGroup: 7,
  saw: 6,
  sawUndone: 2,
  covered: true,
  asItReads: false
}

type NoticeTag = ActionNotice["_tag"] | O.Option.Value<ReturnType<typeof decodeActionNotice>>["_tag"]

const notices = {
  ActionAccepted: ActionNotice.cases.ActionAccepted.make({ count: 1 }),
  ActionKept: ActionNotice.cases.ActionKept.make({ count: 0 }),
  ActionSet: ActionNotice.cases.ActionSet.make({ count: 2, value: "Métrico" }),
  ActionLeftOut: ActionNotice.cases.ActionLeftOut.make({ count: 2 }),
  ActionPutBack: ActionNotice.cases.ActionPutBack.make({}),
  ActionChanged: ActionNotice.cases.ActionChanged.make({}),
  ActionFixUndone: ActionNotice.cases.ActionFixUndone.make({}),
  ActionProposalRejected: ActionNotice.cases.ActionProposalRejected.make({}),
  ActionFixesUndone: ActionNotice.cases.ActionFixesUndone.make({ count: 2 })
} satisfies { readonly [Tag in NoticeTag]: Extract<ActionNotice, { readonly _tag: Tag }> }

it.effect(
  "round-trips every notice from a Review press through the stored queue and back to Review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const notice of R.values(notices)) {
      const press = Act.cases.Row.make({
        type: "Row",
        step: "press-1",
        row: "row-2",
        label: "Label captured at the press",
        notice: O.some(notice),
        decision: ReviewDecision.make({ edits: R.singleton(storedChoice, "Replace") })
      })
      const queued = yield* queueReviewPress({ ...at, press })
      const kept = yield* QueuedReviewAct.FromJson.encodeEffect(queued)
      const restored = yield* QueuedReviewAct.FromJson.decodeEffect(kept)
      expect(restored).toEqual(queued)
      assertTrue(DecideRow.Command.is(restored.command))
      expect(reviewNoticeFromText(restored.command.notice)).toEqual(O.some(notice))
      const wire = yield* DecideRow.Command.encodeEffect(restored.command)
      expect(wire.notice).toEqual(notice)
    }
  })
)

it("validates the persisted notice's action, count and value independently of the fallback label", () => {
  expect(S.decodeOption(S.fromJsonString(ActionNotice))('{"_tag":"ActionRedone","step":"name"}')).toEqual(O.none())
  expect(ActionNotice.decodeUnknownOption({ ...notices.ActionSet, count: 50_001 })).toEqual(O.none())
  expect(ActionNotice.decodeUnknownOption({ ...notices.ActionSet, value: Str.repeat(121)("a") })).toEqual(O.none())
  expect(ActionNotice.decodeUnknownOption({ ...notices.ActionSet, value: { nested: "value" } })).toEqual(O.none())
})

it.effect(
  "keeps the row's last seen acts, the matching and its new stored-item answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const press = Act.cases.Row.make({
      type: "Row",
      step: "press-1",
      row: "row-2",
      label: "Replace the item",
      decision: ReviewDecision.make({ edits: R.singleton(storedChoice, "Replace") })
    })
    const queued = yield* queueReviewPress({ ...at, press })
    expect(queued.commandId).toBe(at.commandId)
    assertTrue(DecideRow.Command.is(queued.command))
    const wire = yield* DecideRow.Command.encodeEffect(queued.command)
    expect(wire).not.toHaveProperty("notice")
    const legacy = yield* DecideRow.Command.decodeEffect(wire)
    expect(legacy.notice).toBe(noActionNotice)
    expect(queued.command).toEqual(
      DecideRow.Command.make({
        importId: at.importId,
        step: "press-1",
        row: RowId.make("row-2"),
        label: "Replace the item",
        opening: 2,
        madeOn: 4,
        sawGroup: 7,
        saw: 6,
        sawUndone: 2,
        covered: true,
        asItReads: false,
        flags: '{"stored":"Replace"}'
      })
    )
  })
)

it.effect(
  "preserves the matched order of the group's patches and row lists",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const press = Act.group({
      step: "press-2",
      label: "Review two rows",
      parts: [
        ActPart.make({
          patch: Patch.cases.Edit.make({ kind: "Edit", column: storedChoice, value: "Keep" }),
          rows: ["row-2"]
        }),
        ActPart.make({ patch: Patch.cases.LeaveOut.make({ kind: "LeaveOut" }), rows: ["row-3"] })
      ]
    })
    const queued = yield* queueReviewPress({ ...at, press })
    expect(queued.command).toEqual(
      DecideGroup.Command.make({
        importId: at.importId,
        step: "press-2",
        label: "Review two rows",
        opening: 2,
        madeOn: 4,
        seen: 9,
        count: 2,
        patch: '[{"kind":"Stored","choice":"Keep"},{"kind":"LeaveOut"}]',
        rows: '[["row-2"],["row-3"]]'
      })
    )
  })
)

it.effect(
  "fails through the schema channel when a press step exceeds the command bound",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, QueuedReviewAct> {
    const press = Act.cases.Row.make(
      {
        type: "Row",
        step: Str.repeat(65)("x"),
        row: "row-2",
        label: "Replace the item",
        decision: ReviewDecision.make({ edits: R.singleton(storedChoice, "Replace") })
      },
      { disableChecks: true }
    )
    const error = yield* Effect.flip(queueReviewPress({ ...at, press }))
    expect(error).toBeInstanceOf(S.SchemaError)
    expect(error.message).toContain("step")
  })
)
