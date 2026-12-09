/**
 * A draft saved before the review region became a package, and before its decision became a tagged union, still
 * restores. The fixture is the exact localStorage text that build wrote, kept as .txt so no formatter touches it. The
 * rule that would hurt if wrong: a person's unfinished review is never thrown away by a new build.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { act } from "@inventory/review/Draft/Act.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { DecisionFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewDecisionFromFlags } from "@inventory/review/Draft/values/ReviewDecisionFromFlags.value"
import { isKept, isLeftOut, kept, leftOut, open, putBack } from "@inventory/review/Draft/values/RowPlace.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { restoredReview } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"

import before from "../fixtures/draft-before-the-move.txt?raw"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

const asText = S.fromJsonString(SavedProgress).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

describe("a draft saved by the build before the move", () => {
  it.effect(
    "decodes, and encodes back to the same bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const progress = yield* asText.decodeEffect(before)
      expect(progress.step).toBe("review")
      const again = yield* asText.encodeEffect(progress)
      expect(again).toBe(before)
    })
  )

  it.effect(
    "gives the region the same decisions and the same undo and redo history",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const progress = yield* asText.decodeEffect(before)
      assertTrue(O.isSome(progress.review), "expected a present test value")
      const review = progress.review.value
      const state = restoredReview(review)
      expect(A.sort([...HashMap.keys(state.decisions)], Order.String)).toEqual(["row-148", "row-195"])
      expect(O.map(HashMap.get(state.decisions, "row-148"), (d) => d.accepted)).toEqual(O.some(["sku"]))
      expect(A.map(state.undo, (step) => step.label)).toEqual(["2 fixes accepted"])
      expect(A.map(state.redo, (step) => step.label)).toEqual(["2 rows left out"])
      // The redo step holds the two rows as they were when it was undone: left out, not kept before.
      const redo = state.redo[0]
      assertDefined(redo)
      const redone = redo.before
      expect(O.map(O.flatten(HashMap.get(redone, "row-55")), (d) => d.place)).toEqual(
        O.some({ kind: "LeftOut", wasKept: false })
      )
      // Redo after the restore puts the two rows back out.
      const rows: ReadonlyArray<ReviewRow> = A.map(["row-55", "row-191", "row-148", "row-195"], (id, i) =>
        ReviewRow.make({
          id,
          line: i + 2,
          cells: {}
        })
      )
      const after = act({
        columns: reviewColumns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state,
        action: Action.cases.Redo.make({})
      }).state
      expect(O.map(R.get(R.fromEntries(after.decisions), "row-191"), (d) => d.place.kind)).toEqual(O.some("LeftOut"))
    })
  )
})

it.effect(
  "projects a structurally valid decision and leaves column checks to the codec",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    | ReviewDecision
    | {
        readonly out?: boolean
        readonly kept?: boolean
        readonly accepted?: readonly string[]
        readonly reverted?: readonly string[]
        readonly edits?: { readonly [x: string]: string }
      }
  > {
    const decision: ReviewDecision.Encoded = { place: open, accepted: [""], reverted: [], edits: {} }
    const flags = toFlags(decision)
    expect(flags).toEqual({ accepted: [""] })
    const failure = yield* Effect.flip(ReviewDecisionFromFlags.decodeEffect(flags))
    expect(S.isSchemaError(failure)).toBe(true)
    const invalid = ReviewDecision.make(decision, { disableChecks: true })
    const encodingFailure = yield* Effect.flip(ReviewDecisionFromFlags.encodeEffect(invalid))
    expect(S.isSchemaError(encodingFailure)).toBe(true)
  })
)

describe("the row place", () => {
  it.effect(
    "reads a kept row the person then left out, and putting it back keeps it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decision = yield* ReviewDecisionFromFlags.decodeEffect({ out: true, kept: true })
      expect(decision.place).toEqual({ kind: "LeftOut", wasKept: true })
      expect(putBack(decision.place).kind).toBe("Kept")
      const flags = yield* ReviewDecisionFromFlags.encodeEffect(decision)
      expect(flags).toEqual({ out: true, kept: true })
    })
  )

  it.effect(
    "reads every place discriminant and keeps the two stored flags exact",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const [place, out, keptHere, flags] of [
        [open, false, false, {}],
        [kept, false, true, { kept: true }],
        [leftOut(false), true, false, { out: true }],
        [leftOut(true), true, false, { out: true, kept: true }]
      ] as const) {
        expect([isLeftOut(place), isKept(place)]).toEqual([out, keptHere])
        const decision = ReviewDecision.make({ place })
        expect(toFlags(decision)).toEqual(flags)
        const encoded = yield* ReviewDecisionFromFlags.encodeEffect(decision)
        expect(encoded).toEqual(flags)
        const back = yield* ReviewDecisionFromFlags.decodeEffect(encoded)
        expect(back.place).toEqual(place)
      }
    })
  )

  it.effect(
    "restores written false flags and empty columns and writes only the nonempty fields back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* S.decodeEffect(DecisionFlags)({ out: false, kept: true, accepted: [], reverted: ["unit"] })
      expect(flags).toMatchObject({ out: false, kept: true, accepted: [], reverted: ["unit"], edits: {} })
      const restored = yield* S.encodeEffect(DecisionFlags)(flags)
      expect(restored).toEqual({ kept: true, reverted: ["unit"] })
      const created = yield* S.encodeEffect(DecisionFlags)(DecisionFlags.make({ out: true, accepted: ["name"] }))
      expect(created).toEqual({
        out: true,
        accepted: ["name"]
      })
    })
  )

  it.effect(
    "writes an empty decision as an empty object, as drafts always held it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* ReviewDecisionFromFlags.encodeEffect(ReviewDecision.make({}))
      expect(flags).toEqual({})
    })
  )
})
