/**
 * Every schema the package exports generates only values it accepts (SF-7), and every stored form round-trips.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import {
  CellText,
  ColumnKey,
  DecisionFlags,
  ReviewDecision,
  ReviewDecisionFromFlags,
  RowKey,
  RowPlace
} from "@inventory/review/ReviewDecision"
import {
  Activity,
  ActivityStep,
  CellMark,
  Choice,
  ColumnMatch,
  Counts,
  DraftStep,
  Entry,
  Fix,
  FixGroup,
  GroupPatches,
  GroupRows,
  ImportChange,
  ImportResult,
  Problem,
  ProblemKind,
  QueueEntry,
  ReviewDraft,
  ReviewRow,
  ReviewState,
  ReviewWords,
  RowView,
  SavedDecisions,
  UndoStep,
  Why
} from "@inventory/review/ReviewTypes"
import { ProgressStep, SavedProgress, StoredFile, StoredReview, StoredStep } from "@inventory/review/SavedProgress"

const runs = { arbitrary: { runs: 50 } }
const schemas: Record<string, S.Top> = {
  RowKey,
  ColumnKey,
  CellText,
  RowPlace,
  ReviewDecision,
  DecisionFlags,
  ProgressStep,
  StoredStep,
  StoredReview,
  StoredFile,
  SavedProgress,
  // The region's own shapes. `ReviewColumn` is not here: its `display` is a function, which nothing generates.
  ProblemKind,
  ColumnMatch,
  Why,
  Fix,
  Choice,
  Problem,
  ReviewRow,
  UndoStep,
  ReviewState,
  CellMark,
  RowView,
  FixGroup,
  Entry,
  QueueEntry,
  Counts,
  ActivityStep,
  Activity,
  ImportChange,
  ImportResult,
  SavedDecisions,
  DraftStep,
  ReviewDraft,
  ReviewWords
}

describe("every exported schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
})

describe("stored forms round-trip", () => {
  it.effect("a decision through its flags", () =>
    new TestSchema.Asserts(ReviewDecisionFromFlags).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect.prop(
    "a decision is written as flags the stored form accepts, and written again as the same flags",
    [Arbitrary.schema(ReviewDecision)],
    ([decision]) =>
      Effect.gen(function* () {
        const flags = yield* S.encodeEffect(ReviewDecisionFromFlags)(decision)
        expect(S.is(S.toEncoded(DecisionFlags))(flags)).toBe(true)
        const back = yield* S.decodeEffect(ReviewDecisionFromFlags)(flags)
        const again = yield* S.encodeEffect(ReviewDecisionFromFlags)(back)
        expect(again).toEqual(flags)
      }),
    runs
  )

  // A group act's two texts, each read back as it was written, in order: the n-th patch still goes with the n-th list
  // of rows.
  it.effect("a group act's patches through their text", () =>
    new TestSchema.Asserts(GroupPatches).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect("a group act's rows through their text", () =>
    new TestSchema.Asserts(GroupRows).verifyRoundTripEffect(runs.arbitrary)
  )

  // Every saved progress generated has a size a File can have: the stored size is checked to fit a safe integer.
  it.effect("saved progress through its JSON text", () =>
    new TestSchema.Asserts(S.fromJsonString(SavedProgress)).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect.prop(
    "saved progress written again as the same JSON text",
    [Arbitrary.schema(SavedProgress)],
    ([progress]) =>
      Effect.gen(function* () {
        const codec = S.fromJsonString(SavedProgress)
        const text = yield* S.encodeEffect(codec)(progress)
        const back = yield* S.decodeEffect(codec)(text)
        const again = yield* S.encodeEffect(codec)(back)
        expect(again).toBe(text)
      }),
    runs
  )
})
