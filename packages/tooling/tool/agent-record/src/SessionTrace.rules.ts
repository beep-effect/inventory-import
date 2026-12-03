/**
 * Export the observed session and its turns as one trace, using only rebuilt Witness metadata.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as OtlpResource from "effect/observability/OtlpResource"
import type * as OtlpTracer from "effect/observability/OtlpTracer"

import { FlagSetting, TextSetting } from "@beep/agent-record-model/Common"
import type { WitnessModelCall, WitnessSession, WitnessToolCall, WitnessTurn } from "@beep/agent-record-model/Witness"
import { WitnessRow } from "@beep/agent-record-model/Witness"
import type { SpanKey } from "@beep/observability/Keys"

type OtlpSpan = OtlpTracer.ScopeSpan["spans"][number]
type Attributes = { readonly [K in SpanKey]?: string | number }
type Event = WitnessTurn | WitnessModelCall | WitnessToolCall

const nanos = (millis: number) => (BigInt(millis) * 1_000_000n).toString()
const byTurn = Order.mapInput(Num.Order, (row: Event) => row.turn)
const turnSpanId = (turn: number) => Str.padStart((BigInt(turn) + 2n).toString(16), 16, "0")
const firstSpanId = "0000000000000001"

const attributesOf = (row: Event): Attributes => {
  if (WitnessRow.guards.turn(row)) return { "agent.turn.index": row.turn, "agent.turn.role": row.role }
  if (WitnessRow.guards.toolCall(row))
    return {
      "gen_ai.tool.name": row.tool,
      "agent.tool.result": FlagSetting.guards.Known(row.failed)
        ? row.failed.value
          ? "failed"
          : "succeeded"
        : "unknown"
    }
  return {
    "gen_ai.response.model": TextSetting.guards.Known(row.model) ? row.model.value : "unknown",
    "gen_ai.usage.input_tokens": row.usage.input,
    "gen_ai.usage.output_tokens": row.usage.output
  }
}

/** Represent calls as point spans because Witness records their timestamp only. */
export const sessionTrace = (input: {
  readonly traceId: string
  readonly session: WitnessSession
  readonly events: ReadonlyArray<Event>
}): OtlpTracer.TraceData => {
  const point = (props: {
    readonly name: string
    readonly spanId: string
    readonly parentSpanId?: string
    readonly at: number
    readonly through: number
    readonly attributes: Attributes
  }): OtlpSpan => ({
    traceId: input.traceId,
    spanId: props.spanId,
    parentSpanId: props.parentSpanId,
    name: props.name,
    kind: 1,
    startTimeUnixNano: nanos(props.at),
    endTimeUnixNano: nanos(props.through),
    attributes: A.map(R.toEntries<string, string | number>(props.attributes), ([key, value]) => ({
      key,
      value: P.isNumber(value) ? { intValue: value.toString() } : { stringValue: value }
    })),
    droppedAttributesCount: 0,
    droppedEventsCount: 0,
    droppedLinksCount: 0,
    events: [],
    links: [],
    status: { code: props.attributes["agent.tool.result"] === "failed" ? 2 : 0 }
  })
  const start = DateTime.toEpochMillis(input.session.startedAt)
  const end = A.reduce(input.events, start, (latest, row) => Math.max(latest, DateTime.toEpochMillis(row.at)))
  const root = point({
    name: "Session",
    spanId: firstSpanId,
    at: start,
    through: end,
    attributes: {
      "agent.session.id": input.session.session.sessionId,
      "agent.session.harness": input.session.session.harness
    }
  })
  const turns = HashSet.fromIterable(A.map(A.filter(input.events, WitnessRow.guards.turn), (event) => event.turn))
  const spans = A.map(A.sort(input.events, byTurn), (row, index) => {
    const isTurn = WitnessRow.guards.turn(row)
    const at = DateTime.toEpochMillis(row.at)
    return point({
      name: isTurn ? "Turn" : WitnessRow.guards.modelCall(row) ? "Model call" : "Tool call",
      spanId: isTurn ? turnSpanId(row.turn) : `f${Str.padStart((index + 1).toString(16), 15, "0")}`,
      parentSpanId: isTurn || !HashSet.has(turns, row.turn) ? firstSpanId : turnSpanId(row.turn),
      at,
      through: at,
      attributes: attributesOf(row)
    })
  })
  return {
    resourceSpans: [
      {
        resource: OtlpResource.make({ serviceName: "agent-record" }),
        scopeSpans: [{ scope: { name: "agent-record.viewer" }, spans: [root, ...spans] }]
      }
    ]
  }
}
