/**
 * The session trace the viewer reads: each turn, model call and tool call of an invented session becomes one span, under
 * its turn when the turn was recorded, carrying the attributes the page shows.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { WitnessModelCall, WitnessSession, WitnessToolCall, WitnessTurn } from "@beep/agent-record-model/Witness"

import { sessionTrace } from "../src/SessionTrace.rules.ts"

const unknown = { kind: "Unknown" } as const
const session = { harness: "ClaudeCode", sessionId: "trace-fixture" } as const
const evidence = [Str.repeat("a", 64)]
const parsedBy = "claude-code@1"
const at = (second: number) => `2031-01-02T00:00:0${second}Z`
const usage = { input: 13, output: 7, cacheRead: 0, cacheWrite: 0 }
const nanos = (text: string) => (BigInt(DateTime.toEpochMillis(DateTime.makeUnsafe(text))) * 1_000_000n).toString()

const fixture = Effect.gen(function* () {
  const witnessed = yield* S.decodeUnknownEffect(WitnessSession)({
    kind: "session",
    session,
    writer: { person: "octocat", machine: "invented", account: unknown },
    repository: "example/widgets",
    worktree: unknown,
    branch: unknown,
    settings: {
      modelAsked: unknown,
      modelAnswered: unknown,
      effort: unknown,
      ultracode: unknown,
      fastMode: unknown,
      harnessVersion: unknown,
      route: unknown
    },
    startedAt: "2031-01-02T00:00:00.000Z",
    parsedBy,
    evidence
  })
  const turn = yield* S.decodeUnknownEffect(WitnessTurn)({
    kind: "turn",
    session,
    turn: 1,
    role: "Person",
    at: at(1),
    parsedBy,
    evidence
  })
  const model = (input: { readonly turn: number; readonly second: number; readonly model: unknown }) =>
    S.decodeUnknownEffect(WitnessModelCall)({
      kind: "modelCall",
      session,
      turn: input.turn,
      model: input.model,
      effort: unknown,
      usage,
      at: at(input.second),
      parsedBy,
      evidence
    })
  const tool = (input: { readonly tool: string; readonly second: number; readonly failed: unknown }) =>
    S.decodeUnknownEffect(WitnessToolCall)({
      kind: "toolCall",
      session,
      turn: 1,
      tool: input.tool,
      failed: input.failed,
      at: at(input.second),
      parsedBy,
      evidence
    })
  const named = yield* model({ turn: 1, second: 2, model: { kind: "Known", value: "invented-model" } })
  const succeeded = yield* tool({ tool: "InventedSuccess", second: 3, failed: { kind: "Known", value: false } })
  const failed = yield* tool({ tool: "InventedFailure", second: 4, failed: { kind: "Known", value: true } })
  const unrecorded = yield* tool({ tool: "InventedUnknown", second: 5, failed: unknown })
  const orphan = yield* model({ turn: 2, second: 6, model: unknown })
  return { witnessed, events: [orphan, turn, named, succeeded, failed, unrecorded] }
})

describe("the session trace", () => {
  it.effect(
    "nests calls under their recorded turn, says each tool's result and model, and spans the session to its last event",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { witnessed, events } = yield* fixture
      const trace = sessionTrace({ traceId: Str.repeat("1", 32), session: witnessed, events })
      const spans = A.flatMap(trace.resourceSpans, (resource) => A.flatMap(resource.scopeSpans, (scope) => scope.spans))
      expect(A.map(spans, (span) => span.name)).toEqual([
        "Session",
        "Turn",
        "Model call",
        "Tool call",
        "Tool call",
        "Tool call",
        "Model call"
      ])
      expect(A.map(spans, (span) => span.parentSpanId)).toEqual([
        undefined,
        "0000000000000001",
        "0000000000000003",
        "0000000000000003",
        "0000000000000003",
        "0000000000000003",
        "0000000000000001"
      ])
      expect(A.map(spans, (span) => span.spanId)).toEqual([
        "0000000000000001",
        "0000000000000003",
        "f000000000000002",
        "f000000000000003",
        "f000000000000004",
        "f000000000000005",
        "f000000000000006"
      ])
      expect(A.map(spans, (span) => span.attributes)).toEqual([
        [
          { key: "agent.session.id", value: { stringValue: "trace-fixture" } },
          { key: "agent.session.harness", value: { stringValue: "ClaudeCode" } }
        ],
        [
          { key: "agent.turn.index", value: { intValue: "1" } },
          { key: "agent.turn.role", value: { stringValue: "Person" } }
        ],
        [
          { key: "gen_ai.response.model", value: { stringValue: "invented-model" } },
          { key: "gen_ai.usage.input_tokens", value: { intValue: "13" } },
          { key: "gen_ai.usage.output_tokens", value: { intValue: "7" } }
        ],
        [
          { key: "gen_ai.tool.name", value: { stringValue: "InventedSuccess" } },
          { key: "agent.tool.result", value: { stringValue: "succeeded" } }
        ],
        [
          { key: "gen_ai.tool.name", value: { stringValue: "InventedFailure" } },
          { key: "agent.tool.result", value: { stringValue: "failed" } }
        ],
        [
          { key: "gen_ai.tool.name", value: { stringValue: "InventedUnknown" } },
          { key: "agent.tool.result", value: { stringValue: "unknown" } }
        ],
        [
          { key: "gen_ai.response.model", value: { stringValue: "unknown" } },
          { key: "gen_ai.usage.input_tokens", value: { intValue: "13" } },
          { key: "gen_ai.usage.output_tokens", value: { intValue: "7" } }
        ]
      ])
      expect(A.map(spans, (span) => span.status.code)).toEqual([0, 0, 0, 0, 2, 0, 0])
      expect(A.map(spans, (span) => span.startTimeUnixNano)).toEqual([
        nanos("2031-01-02T00:00:00Z"),
        nanos(at(1)),
        nanos(at(2)),
        nanos(at(3)),
        nanos(at(4)),
        nanos(at(5)),
        nanos(at(6))
      ])
      expect(A.map(spans, (span) => span.endTimeUnixNano)).toEqual([
        nanos(at(6)),
        nanos(at(1)),
        nanos(at(2)),
        nanos(at(3)),
        nanos(at(4)),
        nanos(at(5)),
        nanos(at(6))
      ])
    })
  )

  it.effect(
    "is one session span from start to start when no event was recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const { witnessed } = yield* fixture
      const trace = sessionTrace({ traceId: Str.repeat("2", 32), session: witnessed, events: [] })
      const spans = A.flatMap(trace.resourceSpans, (resource) => A.flatMap(resource.scopeSpans, (scope) => scope.spans))
      expect(A.map(spans, (span) => [span.name, span.startTimeUnixNano, span.endTimeUnixNano])).toEqual([
        ["Session", nanos("2031-01-02T00:00:00Z"), nanos("2031-01-02T00:00:00Z")]
      ])
    })
  )
})
