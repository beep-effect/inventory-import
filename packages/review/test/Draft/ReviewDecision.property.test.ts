/**
 * Public review data schemas generate valid values. Stored decision flags and saved progress round-trip.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { Action, ActionType, RevertHow } from "@inventory/review/Draft/values/Action.value"
import { CellText } from "@inventory/review/Draft/values/CellText.value"
import { ColumnKey } from "@inventory/review/Draft/values/ColumnKey.value"
import { DecisionFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewDecisionFromFlags } from "@inventory/review/Draft/values/ReviewDecisionFromFlags.value"
import { RowKey } from "@inventory/review/Draft/values/RowKey.value"
import { RowPlace, RowPlaceKind } from "@inventory/review/Draft/values/RowPlace.value"
import { TotalCells } from "@inventory/review/Draft/values/TotalCells.value"
import {
  Act,
  ActPart,
  ActType,
  Activity,
  ActivitySource,
  ActivityStep,
  AnswerKind,
  AppliedHow,
  AppliedHowKind,
  CellMark,
  CellMarkState,
  ChangeDecider,
  ChangeHow,
  ChangeSource,
  Choice,
  ColumnCandidate,
  ColumnMatch,
  ColumnMatchSource,
  ColumnMatchState,
  ColumnSize,
  Confidence,
  Counts,
  Decided,
  DraftStep,
  Entry,
  EntryType,
  Fact,
  FilterId,
  Fix,
  FixGroup,
  FixSource,
  GroupHeading,
  GroupHeadingKind,
  GroupPatches,
  GroupRows,
  HeldBy,
  HeldRow,
  ImportChange,
  ImportResult,
  MarkSource,
  Patch,
  PatchKind,
  Problem,
  ProblemAnswer,
  ProblemKind,
  ProblemTone,
  QueueEntry,
  ReadyRow,
  ReviewDraft,
  ReviewRow,
  ReviewState,
  ReviewWords,
  RowStanding,
  RowStandingKind,
  RowStatus,
  RowView,
  SavedDecisions,
  Step,
  UndoStep,
  Variant,
  Why
} from "@inventory/review/ReviewTypes"
import { ProgressStep } from "@inventory/review/SavedProgress/values/ProgressStep.value"
import { SavedProgress } from "@inventory/review/SavedProgress/values/SavedProgress.value"
import { StoredFile } from "@inventory/review/SavedProgress/values/StoredFile.value"
import { StoredReview } from "@inventory/review/SavedProgress/values/StoredReview.value"
import { StoredStep } from "@inventory/review/SavedProgress/values/StoredStep.value"

const runs = { arbitrary: { runs: 50 } }
const schemas: Record<string, S.Top> = {
  RowKey,
  ColumnKey,
  CellText,
  RowPlace,
  RowPlaceKind,
  ReviewDecision,
  ReviewDecisionFromFlags,
  DecisionFlags,
  ProgressStep,
  StoredStep,
  StoredReview,
  StoredFile,
  SavedProgress,
  ProblemKind,
  ColumnCandidate,
  ColumnMatch,
  Why,
  Fix,
  Choice,
  Patch,
  Problem,
  ReviewRow,
  UndoStep,
  Variant,
  ReviewState,
  CellMark,
  RowView,
  FixGroup,
  Entry,
  QueueEntry,
  ReadyRow,
  Action,
  ActionType,
  RevertHow,
  TotalCells,
  Act,
  ActPart,
  ActType,
  ActivitySource,
  CellMarkState,
  ChangeDecider,
  ChangeHow,
  ChangeSource,
  ColumnMatchSource,
  ColumnMatchState,
  ColumnSize,
  Confidence,
  Decided,
  EntryType,
  FilterId,
  FixSource,
  HeldBy,
  AnswerKind,
  AppliedHowKind,
  GroupHeadingKind,
  RowStandingKind,
  AppliedHow,
  GroupHeading,
  ProblemAnswer,
  RowStanding,
  MarkSource,
  PatchKind,
  ProblemTone,
  RowStatus,
  Fact,
  GroupPatches,
  GroupRows,
  HeldRow,
  ActivityStep,
  Activity,
  ImportChange,
  ImportResult,
  SavedDecisions,
  Step,
  DraftStep,
  ReviewDraft,
  ReviewWords
}

describe("public review schemas generate valid values (Counts and group acts checked separately)", () => {
  // ReviewColumn carries a display function. FileNotKept is a tag-only storage error covered in SavedProgress.test.ts.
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

it.prop(
  "group acts tally the rows in their parts",
  [Arbitrary.schema(Act.cases.group)],
  ([group]) => {
    expect(group.count).toBeGreaterThan(0)
    expect(group.parts.length).toBeGreaterThan(0)
    expect(A.every(group.parts, (part) => A.isReadonlyArrayNonEmpty(part.rows))).toBe(true)
    expect(group.count).toBe(A.flatMap(group.parts, (part) => part.rows).length)
  },
  runs
)

const groupActInput: Act.Encoded = {
  type: "group",
  step: "step-1",
  parts: [{ patch: { kind: "leaveOut" }, rows: ["a", "b"] }],
  label: "2 rows left out",
  count: 2
}

it.effect("decodes a group act whose count agrees with its rows", () =>
  new TestSchema.Asserts(Act).decoding().succeedEffect(groupActInput)
)

it.effect("refuses a group act with the wrong row count", () =>
  S.decodeEffect(Act)({ ...groupActInput, count: 1 }).pipe(Effect.flip)
)

it.effect("refuses a group act with no parts", () =>
  S.decodeEffect(Act)({ ...groupActInput, parts: [], count: 0 }).pipe(Effect.flip)
)

it.effect("refuses a group act with a part naming no rows", () =>
  S.decodeEffect(Act)({
    ...groupActInput,
    parts: [{ patch: { kind: "leaveOut" }, rows: [] }],
    count: 0
  }).pipe(Effect.flip)
)

it("documents optional review fields on the encoded keys", () => {
  const fields = [
    {
      schema: Problem,
      name: "Problem",
      key: "answer",
      description:
        "What would settle it: a fix, a pick between choices, a value to type into its column, or none (the " +
        "person edits nothing here and leaves the row out)."
    },
    {
      schema: ReviewRow,
      name: "ReviewRow",
      key: "standing",
      description:
        "What the caller says of the row: nothing wrong (ready), a problem, left out by its rule, or already " +
        'stored. A stored row shows under All with its tag (`words.stored`, "Already there"), counts apart from ' +
        'Needs you, Ready and Left out, and offers no answer, not even "Leave out".'
    },
    {
      schema: FixGroup,
      name: "FixGroup",
      key: "heading",
      description: "How its heading and button name the change: its value, a label, or none"
    }
  ]
  for (const { schema, name, key, description } of fields) {
    const document = S.toJsonSchemaDocument(schema)
    expect(document.definitions[`@beep/inventory/review/ReviewRegion/${name}`]).toMatchObject({
      properties: { [key]: { allOf: expect.arrayContaining([{ description }]) } }
    })
  }
})

describe("review counts", () => {
  for (const seed of [0, 1, 62123]) {
    it.effect(
      `completes 50 Counts cases with seed ${seed}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        let nonzero = false
        const checked = yield* Arbitrary.checkEffect(
          Arbitrary.schema(Counts),
          (counts) => {
            nonzero ||= counts.total > 0
            return S.is(Counts)(counts)
          },
          { runs: 50, seed }
        )
        expect(checked).toMatchObject({ runs: 50 })
        expect(Arbitrary.formatCheckFailure(checked)).toBeUndefined()
        expect(nonzero).toBe(true)
      })
    )
  }
  const n = S.Natural.check(S.isLessThanOrEqualTo(1000))
  it.prop(
    "accepts coherent counts and refuses each contradictory tally",
    { ready: n, out: n, stored: n, blocked: n, hard: n, first: n, second: n, applied: n },
    ({ ready, out, stored, blocked, hard, first, second, applied }) => {
      const kinds = HashMap.make(["first", first], ["second", second])
      const needs = first + second
      const cannot = blocked + hard
      const counts = {
        kinds,
        needs,
        cannot,
        blocked,
        ready,
        out,
        stored,
        applied,
        total: needs + cannot + ready + out + stored
      }
      expect(S.is(Counts)(counts)).toBe(true)
      expect(S.is(Counts)({ ...counts, total: counts.total + 1 })).toBe(false)
      expect(S.is(Counts)({ ...counts, blocked: cannot + 1 })).toBe(false)
      expect(S.is(Counts)({ ...counts, kinds: HashMap.set(kinds, "first", first + 1) })).toBe(false)
    }
  )
})

describe("stored forms round-trip", () => {
  it.effect("a decision through its flags", () =>
    new TestSchema.Asserts(ReviewDecisionFromFlags).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect.prop(
    "a decision is written as flags the stored form accepts, and written again as the same flags",
    [Arbitrary.schema(ReviewDecision)],
    Effect.fnUntraced(function* ([decision]): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* S.encodeEffect(ReviewDecisionFromFlags)(decision)
      expect(S.is(S.toEncoded(DecisionFlags))(flags)).toBe(true)
      expect(toFlags(decision)).toEqual(flags)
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

  it.effect(
    "preserves a reverted column in saved review JSON",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const progress = SavedProgress.make({
        savedAt: DateTime.makeUnsafe("2026-11-29T00:00:00Z"),
        review: StoredReview.makeOption({
          decisions: { row: ReviewDecision.make({ reverted: ["unit"] }) },
          undo: []
        })
      })
      const codec = S.fromJsonString(SavedProgress)
      const text = yield* S.encodeEffect(codec)(progress)
      const back = yield* S.decodeEffect(codec)(text)
      expect(back).toEqual(progress)
      expect(O.flatMap(back.review, (review) => O.fromUndefinedOr(review.decisions.row?.reverted))).toEqual(
        O.some(["unit"])
      )
    })
  )

  // Every saved progress generated has a size a File can have: the stored size is drawn as a safe integer.
  it.effect("saved progress through its JSON text", () =>
    new TestSchema.Asserts(S.fromJsonString(SavedProgress)).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect.prop(
    "saved progress written again as the same JSON text",
    [Arbitrary.schema(SavedProgress)],
    Effect.fnUntraced(function* ([progress]): Effect.fn.Return<void, S.SchemaError> {
      const codec = S.fromJsonString(SavedProgress)
      const text = yield* S.encodeEffect(codec)(progress)
      const back = yield* S.decodeEffect(codec)(text)
      const again = yield* S.encodeEffect(codec)(back)
      expect(again).toBe(text)
    }),
    runs
  )
})
