import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Outcome } from "@inventory/review/Draft/Act.rules"
import { act, labelOf } from "@inventory/review/Draft/Act.rules"
import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { labelValue } from "@inventory/review/Draft/DraftWords.rules"
import { waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { undoLabelMax, undoStepsKept } from "@inventory/review/Draft/values/UndoStep.value"
import { restoredReview, storedReview } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { columns, makeRows, recheck } from "@inventory/review/fixtures/fabrication"

const rows = makeRows({ size: 178 })
const run: {
  (action: Action): (state: ReviewState) => Outcome
  (state: ReviewState, action: Action): Outcome
} = dual(2, (state: ReviewState, action: Action): Outcome =>
  act({ columns, fixable: fixableBy([]), rejects: false, rows, state, action, recheck: O.some(recheck) })
)

/** The gallery file's group of Each rows: none would fail the test that asks for it. */
const eachGroup = A.findFirst(
  waitingGroups({
    kind: O.none(),
    views: viewRows({
      columns,
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: emptyState,
      recheck: O.some(recheck)
    })
  }),
  (candidate) => candidate.id === "unit:each"
)

describe("review history keeps the newest 200 steps, and labels shorten the value (answer 4)", () => {
  it.effect(
    "edit 201 still saves: history keeps the newest 200 steps and every decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const group = yield* Effect.fromOption(eachGroup)
      const rowId = group.rowIds[0]
      assertDefined(rowId)
      const edits = A.makeBy(undoStepsKept + 1, (i) =>
        Action.cases.Edit.make({ rowId, column: "unit", value: `v${i}` })
      )
      const state = A.reduce(edits, emptyState, (state, action) => run(state, action).state)
      expect(state.undo).toHaveLength(undoStepsKept)
      // The oldest step kept is the second edit: what it takes back is the first edit's value, not an empty row.
      const oldest = yield* Effect.fromOption(A.head(state.undo))
      assertSome(oldest.before.pipe(HashMap.get(rowId), O.flatten), ReviewDecision.make({ edits: { unit: "v0" } }))
      assertSome(HashMap.get(state.decisions, rowId), ReviewDecision.make({ edits: { unit: "v200" } }))
      const stored = storedReview(state)
      expect(stored.undo).toHaveLength(undoStepsKept)
      expect(restoredReview(stored).undo).toHaveLength(undoStepsKept)
    })
  )

  it.effect(
    "a group choice of a long value has a label saved progress keeps, ending in an ellipsis",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
      const group = yield* Effect.fromOption(eachGroup)
      const value = Str.repeat(201)("x")
      const chosen = run(emptyState, Action.cases.ChooseGroup.make({ groupId: group.id, value, except: [] }))
      const label = labelOf(chosen)
      expect(Str.length(label)).toBeLessThanOrEqual(undoLabelMax)
      assertTrue(Str.endsWith("…")(label))
      expect(label).toBe(`${group.rowIds.length} rows set to ${Str.repeat(119)("x")}…`)
      expect(storedReview(chosen.state).undo).toHaveLength(1)
    })
  )

  it("a short value is named whole", () => {
    expect(labelValue("40 L")).toBe("40 L")
    expect(labelValue(Str.repeat(120)("y"))).toBe(Str.repeat(120)("y"))
  })
})
