/**
 * Every schema the package exports generates only values it accepts (SF-7), and every stored form round-trips.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import {
  CellText,
  ColumnKey,
  DecisionFlags,
  ReviewDecision,
  ReviewDecisionFromFlags,
  RowKey,
  RowPlace
} from "@inventory/review/ReviewDecision"
import { Action } from "@inventory/review/ReviewDraft"
import {
  Act,
  ActPart,
  Activity,
  ActivityStep,
  CellMark,
  Choice,
  ColumnCandidate,
  ColumnMatch,
  Counts,
  DraftStep,
  Entry,
  Fact,
  Fix,
  FixGroup,
  GroupPatches,
  GroupRows,
  ImportChange,
  ImportResult,
  Patch,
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
  ColumnCandidate,
  ColumnMatch,
  Why,
  Fix,
  Choice,
  Patch,
  Problem,
  ReviewRow,
  UndoStep,
  ReviewState,
  CellMark,
  RowView,
  FixGroup,
  Entry,
  QueueEntry,
  Action,
  Act,
  ActPart,
  Fact,
  GroupPatches,
  GroupRows,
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

it("documents optional review fields on the encoded keys", () => {
  const fields = [
    {
      schema: Problem,
      name: "Problem",
      key: "fix",
      description: "What would settle it. Without one the person edits the value or leaves the row out."
    },
    {
      schema: ReviewRow,
      name: "ReviewRow",
      key: "problem",
      description: "Why this row needs the person. A row without one is ready."
    },
    {
      schema: FixGroup,
      name: "FixGroup",
      key: "label",
      description: "The fix's `label`, when its rows end in different values."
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
  it.effect.prop(
    "a decision through its flags",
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

  // A file's size as the browser gives it is a safe integer; the decoded ByteSize admits more, which the stored
  // number cannot hold, so the round trip is asked of sizes a File can have.
  const fileSized = Arbitrary.filter(Arbitrary.schema(SavedProgress), (progress) =>
    O.match(progress.file, {
      onNone: () => true,
      onSome: (file) => O.isSome(ByteSize.toNumber(file.size))
    })
  )
  it.effect.prop(
    "saved progress through its JSON text",
    [fileSized],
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
