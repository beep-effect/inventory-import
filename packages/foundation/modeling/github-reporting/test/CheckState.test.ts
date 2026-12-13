import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"

import {
  CheckRunCompleted,
  CheckRunConclusion,
  CheckRunInProgress,
  CheckRunProjection,
  CheckState,
  projectCheckState
} from "@beep/github-reporting/CheckState"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { fcRuns } from "./support/fcRuns.ts"

// literal-case: GitHub REST API check-run conclusion spellings
const GitHubCheckConclusion = LiteralKit([
  "action_required",
  "cancelled",
  "failure",
  "neutral",
  "skipped",
  "stale",
  "success",
  "timed_out"
])

describe("CheckState", () => {
  it("decodes every state in the vocabulary", () => {
    for (const state of CheckState.literals) {
      assert.strictEqual(
        flow(
          CheckState.decodeResult,
          Result.getOrThrowWith((error) => error)
        )(state),
        state
      )
    }
  })

  it("rejects GitHub's cancelled — it is not a state a pipeline reports", () => {
    assert.throws(() =>
      flow(
        CheckState.decodeUnknownResult,
        Result.getOrThrowWith((error) => error)
      )("cancelled")
    )
  })

  it("projects every state onto the wire, exhaustively", () => {
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Running"), { status: "in_progress" })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Pass"), {
      status: "completed",
      conclusion: "success"
    })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Fail"), {
      status: "completed",
      conclusion: "failure"
    })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Warn"), {
      status: "completed",
      conclusion: "neutral"
    })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("UserInteractionRequired"), {
      status: "completed",
      conclusion: "action_required"
    })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Skipped"), {
      status: "completed",
      conclusion: "skipped"
    })
    assert.deepStrictEqual<CheckRunProjection.Encoded>(projectCheckState("Timeout"), {
      status: "completed",
      conclusion: "timed_out"
    })
    assert.strictEqual(
      CheckState.literals.length,
      7,
      "a state was added without extending this table; it must fail here, not fall through the default arm silently"
    )
  })

  it("every completed projection lands inside GitHub's conclusion set", () => {
    const wire = HashSet.fromIterable<string>(GitHubCheckConclusion.literals)
    for (const state of CheckState.literals) {
      const projected = projectCheckState(state)
      if (projected.status === "completed") {
        assertTrue(
          HashSet.has(wire, projected.conclusion),
          `${state} projects to unknown conclusion ${projected.conclusion}`
        )
      }
    }
  })

  it("only Running projects to in_progress, and it carries no conclusion", () => {
    for (const state of CheckState.literals) {
      const projected = projectCheckState(state)
      if (state === "Running") {
        assert.strictEqual(projected.status, "in_progress")
        assertFalse("conclusion" in projected)
      } else {
        assert.strictEqual(projected.status, "completed")
      }
    }
  })
})

describe("check-run schema contracts", () => {
  it.effect(
    "decodes every conclusion and excludes cancelled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const conclusion of CheckRunConclusion.literals) {
        const value = yield* CheckRunConclusion.decodeEffect(conclusion)
        assert.strictEqual(value, conclusion)
        assertTrue(GitHubCheckConclusion.is(conclusion))
      }
      assert.strictEqual(CheckRunConclusion.literals.length, 6)
      assertFalse(CheckRunConclusion.is("cancelled"))
    })
  )

  it.effect(
    "preserves plain wire objects and requires completed conclusions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const running = CheckRunInProgress.make({})
      const completed = CheckRunCompleted.make({ conclusion: "neutral" })
      assert.deepStrictEqual<CheckRunProjection.Encoded>(running, { status: "in_progress" })
      assert.deepStrictEqual<CheckRunProjection.Encoded>(completed, { status: "completed", conclusion: "neutral" })
      const decodedRunning = yield* CheckRunProjection.decodeEffect(running)
      assert.deepStrictEqual(decodedRunning, running)
      const decodedCompleted = yield* CheckRunProjection.decodeEffect(completed)
      assert.deepStrictEqual(decodedCompleted, completed)
      assertFalse("conclusion" in decodedRunning)
      assertFalse(CheckRunProjection.is({ status: "completed" }))
      assertFalse(CheckRunProjection.is({ status: "completed", conclusion: undefined }))
      assertFalse(CheckRunProjection.is({ status: "completed", conclusion: "cancelled" }))
      assertFalse(CheckRunProjection.is({ status: "queued" }))
    })
  )
})

describe("check-run schema properties", () => {
  it.effect.prop(
    "every arbitrary state projects onto a decodable wire projection",
    [Arbitrary.schema(CheckState)],
    Effect.fnUntraced(function* ([state]): Effect.fn.Return<void, S.SchemaError> {
      const projected = projectCheckState(state)
      const decoded = yield* CheckRunProjection.decodeEffect(projected)
      assert.deepStrictEqual(decoded, projected)
      assert.strictEqual(projected.status === "in_progress", state === "Running")
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "an arbitrary projection keeps its conclusion exactly when completed",
    [Arbitrary.schema(CheckRunProjection)],
    Effect.fnUntraced(function* ([projection]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* CheckRunProjection.encodeEffect(projection)
      assert.strictEqual("conclusion" in encoded, projection.status === "completed")
      const decoded = yield* CheckRunProjection.decodeEffect(encoded)
      assert.deepStrictEqual(decoded, projection)
    }),
    { arbitrary: fcRuns(50) }
  )
})
