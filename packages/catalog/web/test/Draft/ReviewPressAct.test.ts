/**
 * A Review step press becomes the model's own command using the place the person acted on.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { queueReviewPress } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
import type { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { storedChoice } from "@inventory/catalog-web/Review/ImportReview.data"
import { RequestId } from "@inventory/kernel/Ids"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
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

it.effect(
  "keeps the row's last seen acts, the matching and its new stored-item answer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const press = Act.cases.Row.make({
      type: "Row",
      step: "press-1",
      row: "row-2",
      label: "Replace the item",
      decision: ReviewDecision.make({ edits: { [storedChoice]: "Replace" } })
    })
    const queued = yield* queueReviewPress({ ...at, press })
    expect(queued.commandId).toBe(at.commandId)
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
        decision: ReviewDecision.make({ edits: { [storedChoice]: "Replace" } })
      },
      { disableChecks: true }
    )
    const error = yield* Effect.flip(queueReviewPress({ ...at, press }))
    expect(error).toBeInstanceOf(S.SchemaError)
    expect(error.message).toContain("step")
  })
)
