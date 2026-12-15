/**
 * The tier gate: fail-closed refusals as values, approved dispatches with
 * audit records, settlement reporting, and the schemas' round trips.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import type { TierGateShape, ToolCallRequest } from "@beep/mcp-kit/TierGate"
import {
  TierGate,
  TierGateAuditRecord,
  TierGateDispatchResult,
  TierGatePolicy,
  TierGateSettlement,
  TierGateVerdict,
  dispatchWithTierGate,
  fromApprovedToolsPolicy
} from "@beep/mcp-kit/TierGate"

import { assertSchemaRoundTrip } from "./support/SchemaRoundTrip.ts"
import { fcRuns } from "./support/fcRuns.ts"

const writeTool = pipe(Tool.make("delete_document", { success: S.String }), (tool) =>
  tool.annotate(Tool.Destructive, true)
)
const readTool = pipe(Tool.make("search_documents", { success: S.String }), (tool) =>
  tool.annotate(Tool.Readonly, true).annotate(Tool.Destructive, false)
)
const nonReadOnlyWriteTool = pipe(Tool.make("write_cache", { success: S.String }), (tool) =>
  tool.annotate(Tool.Destructive, false)
)
const unannotatedTool = Tool.make("unannotated_tool", { success: S.String })

const policyOf = (approvedTools: ReadonlyArray<string>): TierGatePolicy => TierGatePolicy.make({ approvedTools })

const expectRefused = <A>(result: TierGateDispatchResult<A>): TierGateAuditRecord =>
  TierGateDispatchResult.$match(result, {
    Dispatched: () => assert.fail("expected a refusal"),
    Refused: (refused) => refused.audit
  })

const expectDispatched = <A>(
  result: TierGateDispatchResult<A>
): { readonly value: A; readonly audit: TierGateAuditRecord } =>
  TierGateDispatchResult.$match(result, {
    Dispatched: (dispatched) => ({ value: dispatched.value, audit: dispatched.audit }),
    Refused: () => assert.fail("expected a dispatch")
  })

describe("dispatchWithTierGate", () => {
  it.effect(
    "refuses fail-closed as a value for an unapproved destructive tool call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const executions = yield* Ref.make(0)
      const result = yield* dispatchWithTierGate(
        { tool: writeTool, toolCallId: O.some("call-1") },
        Ref.update(executions, Num.increment).pipe(Effect.as("this handler must never run"))
      ).pipe(Effect.provideService(TierGate, fromApprovedToolsPolicy(policyOf([]))))

      const executionCount = yield* Ref.get(executions)
      assert.strictEqual(executionCount, 0)
      const audit = expectRefused(result)
      assert.isTrue(TierGateAuditRecord.is(audit))
      assert.strictEqual(audit.tool, "delete_document")
      assert.strictEqual(audit.outcome, "refused")
      assert.isTrue(audit.destructive)
      assertSome(audit.toolCallId, "call-1")
      assert.isString(audit.occurredAt)
    })
  )

  it.effect(
    "dispatches an approved destructive tool call and produces both the handler result and a schema-valid audit record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const executions = yield* Ref.make(0)
      const result = yield* dispatchWithTierGate(
        { tool: writeTool, toolCallId: O.none() },
        Ref.update(executions, Num.increment).pipe(Effect.as("deleted"))
      ).pipe(Effect.provideService(TierGate, fromApprovedToolsPolicy(policyOf(["delete_document"]))))

      const executionCount = yield* Ref.get(executions)
      assert.strictEqual(executionCount, 1)
      const dispatched = expectDispatched(result)
      assert.strictEqual(dispatched.value, "deleted")
      assert.isTrue(TierGateAuditRecord.is(dispatched.audit))
      assert.strictEqual(dispatched.audit.outcome, "approved")
      assert.strictEqual(dispatched.audit.tool, "delete_document")
      assert.isTrue(dispatched.audit.destructive)
    })
  )

  it.effect(
    "dispatches a read-only tool call without requiring approval and still audits it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* dispatchWithTierGate(
        { tool: readTool, toolCallId: O.none() },
        Effect.succeed("results")
      ).pipe(Effect.provideService(TierGate, fromApprovedToolsPolicy(policyOf([]))))

      const dispatched = expectDispatched(result)
      assert.strictEqual(dispatched.value, "results")
      assert.strictEqual(dispatched.audit.outcome, "approved")
      assert.isFalse(dispatched.audit.destructive)
    })
  )

  it.effect(
    "refuses a non-destructive write without explicit read-only approval",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const executions = yield* Ref.make(0)
      const result = yield* dispatchWithTierGate(
        { tool: nonReadOnlyWriteTool, toolCallId: O.none() },
        Ref.update(executions, Num.increment).pipe(Effect.as("this handler must never run"))
      ).pipe(Effect.provideService(TierGate, fromApprovedToolsPolicy(policyOf([]))))

      const executionCount = yield* Ref.get(executions)
      assert.strictEqual(executionCount, 0)
      const audit = expectRefused(result)
      assert.isTrue(TierGateAuditRecord.is(audit))
      assert.strictEqual(audit.tool, "write_cache")
      assert.strictEqual(audit.outcome, "refused")
      assert.isFalse(audit.destructive)
      assert.strictEqual(audit.reason, "Tool is not marked read-only; approval required.")
    })
  )

  it.effect(
    "refuses an unannotated tool fail-closed as a value, never a throw",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const executions = yield* Ref.make(0)
      const result = yield* dispatchWithTierGate(
        { tool: unannotatedTool, toolCallId: O.none() },
        Ref.update(executions, Num.increment).pipe(Effect.as("this handler must never run"))
      ).pipe(Effect.provideService(TierGate, fromApprovedToolsPolicy(policyOf([]))))

      const executionCount = yield* Ref.get(executions)
      assert.strictEqual(executionCount, 0)
      const audit = expectRefused(result)
      assert.isTrue(TierGateAuditRecord.is(audit))
      assert.strictEqual(audit.tool, "unannotated_tool")
      assert.strictEqual(audit.outcome, "refused")
      assert.isTrue(audit.destructive)
    })
  )
})

interface RecordedSettlement {
  readonly settlement: TierGateSettlement
  readonly tool: string
}

interface RecordingGate {
  readonly gate: TierGate["Service"]
  readonly recorded: Ref.Ref<ReadonlyArray<RecordedSettlement>>
}

describe("recordOutcome settlement", () => {
  const recordingGate = Effect.fnUntraced(function* (
    approvedTools: ReadonlyArray<string>
  ): Effect.fn.Return<RecordingGate> {
    const recorded = yield* Ref.make<ReadonlyArray<RecordedSettlement>>([])
    const evaluate: TierGateShape["evaluate"] = fromApprovedToolsPolicy(policyOf(approvedTools)).evaluate
    const recordOutcome: TierGateShape["recordOutcome"] = dual(
      2,
      (self: ToolCallRequest, settlement: TierGateSettlement): Effect.Effect<void> =>
        Ref.update(recorded, (entries) => [...entries, { settlement, tool: self.tool.name }])
    )
    return { gate: TierGate.of({ evaluate, recordOutcome }), recorded }
  })

  it.effect(
    "reports completed after an approved dispatch succeeds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { gate, recorded } = yield* recordingGate(["delete_document"])
      const result = yield* dispatchWithTierGate(
        { tool: writeTool, toolCallId: O.none() },
        Effect.succeed("deleted")
      ).pipe(Effect.provideService(TierGate, gate))

      expectDispatched(result)
      const settlements = yield* Ref.get(recorded)
      assert.deepStrictEqual(settlements, [{ settlement: "Completed", tool: "delete_document" }])
    })
  )

  it.effect(
    "reports failed after an approved dispatch fails, without widening the error channel",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { gate, recorded } = yield* recordingGate(["delete_document"])
      const failure = yield* dispatchWithTierGate({ tool: writeTool, toolCallId: O.none() }, Effect.fail("boom")).pipe(
        Effect.provideService(TierGate, gate),
        Effect.catch(Effect.succeed)
      )

      assert.strictEqual(failure, "boom")
      const settlements = yield* Ref.get(recorded)
      assert.deepStrictEqual(settlements, [{ settlement: "Failed", tool: "delete_document" }])
    })
  )

  it.effect(
    "reports interrupted when an approved dispatch is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { gate, recorded } = yield* recordingGate(["delete_document"])
      const entered = yield* Deferred.make<void>()
      const fiber = yield* dispatchWithTierGate(
        { tool: writeTool, toolCallId: O.none() },
        Deferred.succeed(entered, undefined).pipe(Effect.andThen(Effect.never))
      ).pipe(Effect.provideService(TierGate, gate), Effect.forkChild)
      yield* Deferred.await(entered)
      yield* Fiber.interrupt(fiber)

      const settlements = yield* Ref.get(recorded)
      assert.deepStrictEqual(settlements, [{ settlement: "Interrupted", tool: "delete_document" }])
    })
  )

  it.effect(
    "reports no settlement for a refused dispatch: there was no execution to settle",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { gate, recorded } = yield* recordingGate([])
      const executions = yield* Ref.make(0)
      const result = yield* dispatchWithTierGate(
        { tool: writeTool, toolCallId: O.none() },
        Ref.update(executions, Num.increment).pipe(Effect.as("this handler must never run"))
      ).pipe(Effect.provideService(TierGate, gate))

      const executionCount = yield* Ref.get(executions)
      assert.strictEqual(executionCount, 0)
      expectRefused(result)
      const settlements = yield* Ref.get(recorded)
      assert.deepStrictEqual(settlements, [])
    })
  )

  it.effect(
    "fromApprovedToolsPolicy keeps no settlement record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const gate = fromApprovedToolsPolicy(policyOf(["delete_document"]))
      yield* gate.recordOutcome({ tool: writeTool, toolCallId: O.none() }, "Completed")
    })
  )
})

describe("tier-gate schema parity laws", () => {
  it("owns toolCallId absence on constructed TierGateAuditRecord values", () => {
    const audit = TierGateAuditRecord.make({
      tool: "search_documents",
      outcome: "approved",
      reason: "Tool is read-only and non-destructive; no approval required.",
      destructive: false,
      occurredAt: "2026-07-01T00:00:00.000Z"
    })

    assertNone(audit.toolCallId)
  })

  it.effect(
    "rejects empty toolCallId while decoding TierGateAuditRecord",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TierGateAuditRecord> {
      const error = yield* Effect.flip(
        TierGateAuditRecord.decodeUnknownEffect({
          tool: "search_documents",
          outcome: "approved",
          reason: "Tool is read-only and non-destructive; no approval required.",
          destructive: false,
          toolCallId: "",
          occurredAt: "2026-07-01T00:00:00.000Z"
        })
      )

      assert.isTrue(S.isSchemaError(error))
    })
  )

  it.effect.prop(
    "round-trips schema-derived TierGateAuditRecord values",
    [Arbitrary.schema(TierGateAuditRecord)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: TierGateAuditRecord, value })
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "round-trips schema-derived TierGateSettlement values",
    [Arbitrary.schema(TierGateSettlement)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: TierGateSettlement, value })
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "round-trips schema-derived TierGateVerdict values",
    [Arbitrary.schema(TierGateVerdict)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: TierGateVerdict, value })
    }),
    { arbitrary: fcRuns(50) }
  )

  it.effect.prop(
    "round-trips schema-derived TierGatePolicy values",
    [Arbitrary.schema(TierGatePolicy)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      yield* assertSchemaRoundTrip({ schema: TierGatePolicy, value })
    }),
    { arbitrary: fcRuns(50) }
  )
})
