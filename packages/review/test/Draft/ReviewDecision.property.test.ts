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

import { Act, ActType } from "@inventory/review/Draft/values/Act.value"
import { ActPart } from "@inventory/review/Draft/values/ActPart.value"
import { Action, ActionType, RevertHow } from "@inventory/review/Draft/values/Action.value"
import { AppliedHow, AppliedHowKind } from "@inventory/review/Draft/values/AppliedHow.value"
import { CellMark, CellMarkState } from "@inventory/review/Draft/values/CellMark.value"
import { CellText } from "@inventory/review/Draft/values/CellText.value"
import { ColumnKey } from "@inventory/review/Draft/values/ColumnKey.value"
import { Counts } from "@inventory/review/Draft/values/Counts.value"
import { Decided } from "@inventory/review/Draft/values/Decided.value"
import { DecisionFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import { DraftStep } from "@inventory/review/Draft/values/DraftStep.value"
import { Entry, EntryType } from "@inventory/review/Draft/values/Entry.value"
import { FixGroup } from "@inventory/review/Draft/values/FixGroup.value"
import { GroupHeading, GroupHeadingKind } from "@inventory/review/Draft/values/GroupHeading.value"
import { GroupPatches } from "@inventory/review/Draft/values/GroupPatches.value"
import { GroupRows } from "@inventory/review/Draft/values/GroupRows.value"
import { MarkSource } from "@inventory/review/Draft/values/MarkSource.value"
import { Patch, PatchKind } from "@inventory/review/Draft/values/Patch.value"
import { QueueEntry } from "@inventory/review/Draft/values/QueueEntry.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewDecisionFromFlags } from "@inventory/review/Draft/values/ReviewDecisionFromFlags.value"
import { ReviewDraft } from "@inventory/review/Draft/values/ReviewDraft.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowKey } from "@inventory/review/Draft/values/RowKey.value"
import { RowPlace, RowPlaceKind } from "@inventory/review/Draft/values/RowPlace.value"
import { RowStatus, RowView } from "@inventory/review/Draft/values/RowView.value"
import { SavedDecisions } from "@inventory/review/Draft/values/SavedDecisions.value"
import { Step } from "@inventory/review/Draft/values/Step.value"
import { TotalCells } from "@inventory/review/Draft/values/TotalCells.value"
import { UndoStep } from "@inventory/review/Draft/values/UndoStep.value"
import { Variant } from "@inventory/review/Draft/values/Variant.value"
import { Activity } from "@inventory/review/Region/values/Activity.value"
import { ActivitySource, ActivityStep } from "@inventory/review/Region/values/ActivityStep.value"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { ColumnCandidate } from "@inventory/review/Region/values/ColumnCandidate.value"
import { ColumnMatch, ColumnMatchSource, ColumnMatchState } from "@inventory/review/Region/values/ColumnMatch.value"
import { ColumnSize } from "@inventory/review/Region/values/ColumnSize.value"
import { Confidence } from "@inventory/review/Region/values/Confidence.value"
import { Fact } from "@inventory/review/Region/values/Fact.value"
import { FilterId } from "@inventory/review/Region/values/FilterId.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { FixSource } from "@inventory/review/Region/values/FixSource.value"
import { HeldBy, HeldRow } from "@inventory/review/Region/values/HeldRow.value"
import {
  ChangeDecider,
  ChangeHow,
  ChangeSource,
  ImportChange
} from "@inventory/review/Region/values/ImportChange.value"
import { ImportResult } from "@inventory/review/Region/values/ImportResult.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { AnswerKind, ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind, ProblemTone } from "@inventory/review/Region/values/ProblemKind.value"
import { ReadyRow } from "@inventory/review/Region/values/ReadyRow.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { ReviewWords } from "@inventory/review/Region/values/ReviewWords.value"
import { RowStanding, RowStandingKind } from "@inventory/review/Region/values/RowStanding.value"
import { Why } from "@inventory/review/Region/values/Why.value"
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
  [Arbitrary.schema(Act.cases.Group)],
  ([group]) => {
    expect(group.count).toBeGreaterThan(0)
    expect(group.parts.length).toBeGreaterThan(0)
    expect(A.every(group.parts, (part) => A.isReadonlyArrayNonEmpty(part.rows))).toBe(true)
    expect(group.count).toBe(A.flatMap(group.parts, (part) => part.rows).length)
  },
  runs
)

const groupActInput: Act.Encoded = {
  type: "Group",
  step: "step-1",
  parts: [{ patch: { kind: "LeaveOut" }, rows: ["a", "b"] }],
  label: "2 rows left out",
  count: 2
}

it.effect("decodes a group act whose count agrees with its rows", () =>
  new TestSchema.Asserts(Act).decoding().succeedEffect(groupActInput, {
    ...groupActInput,
    parts: A.map(groupActInput.parts, (part) => ActPart.make(part)),
    notice: O.none()
  })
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
    parts: [{ patch: { kind: "LeaveOut" }, rows: [] }],
    count: 0
  }).pipe(Effect.flip)
)

it("generates valid review marks, row views and fix groups", () => {
  new TestSchema.Asserts(CellMark).arbitrary().verifyGeneration()
  new TestSchema.Asserts(RowView).arbitrary().verifyGeneration()
  new TestSchema.Asserts(FixGroup).arbitrary().verifyGeneration()
})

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
    expect(document.definitions[`@inventory/review/${name}`]).toMatchObject({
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
