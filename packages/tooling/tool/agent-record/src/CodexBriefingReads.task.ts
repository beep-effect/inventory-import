/**
 * Recognize successful calls to the configured briefing tool in captured Codex rollout events.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Briefing, BriefingSubject, SessionBriefingReads } from "@beep/agent-record-model/Briefing"
import { Cursor } from "@beep/agent-record-model/Evidence"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { TranscriptPart } from "./ClaudeWitness.task.ts"
import { decodeEvidenceText } from "./WitnessText.task.ts"
import { $I } from "./internal/identity.ts"

class RolloutEntry extends S.Opaque<RolloutEntry, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.String, payload: S.Unknown }).pipe(
    $I.annotate("RolloutEntry", { description: "A typed entry in a Codex rollout" })
  )
) {}
class RolloutOwner extends S.Opaque<RolloutOwner, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).pipe(
    $I.annotate("RolloutOwner", { description: "The session recorded in the rollout header" })
  )
) {}
class RolloutResponse extends S.Opaque<RolloutResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String,
    name: S.OptionFromOptionalNullOr(S.String),
    namespace: S.OptionFromOptionalNullOr(S.String),
    call_id: S.OptionFromOptionalNullOr(S.String),
    arguments: S.OptionFromOptionalNullOr(S.String),
    output: S.OptionFromOptionalKey(S.Unknown)
  }).pipe(
    $I.annotate("RolloutResponse", { description: "The fields that pair a Codex function call and its response" })
  )
) {}
class RolloutEvent extends S.Opaque<RolloutEvent, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String,
    item: S.Struct({
      type: S.String,
      server: S.String,
      tool: S.String,
      status: S.String,
      arguments: S.Unknown,
      result: S.OptionFromOptionalNullOr(S.Struct({ isError: S.OptionFromOptionalNullOr(S.Boolean) }))
    })
  }).pipe($I.annotate("RolloutEvent", { description: "A recorded MCP tool completion and its result status" }))
) {}
class RolloutText extends S.Opaque<RolloutText, { readonly brand: unique symbol }>()(
  S.Struct({ type: S.String, text: S.String }).pipe(
    $I.annotate("RolloutText", { description: "One textual block from a tool response" })
  )
) {}
const line = S.decodeOption(S.fromJsonString(RolloutEntry))
const briefingJson = S.decodeOption(S.fromJsonString(Briefing))
const briefingSubjectJson = S.decodeOption(S.fromJsonString(BriefingSubject))
const decodeSubject = S.decodeUnknownOption(BriefingSubject)
const sameSubject = S.toEquivalence(BriefingSubject)
// literal-case: These status words follow the native Codex rollout record.
const RolloutMcpStatus = LiteralKit(["completed", "failed"]).pipe(
  $I.annotate("RolloutMcpStatus", { description: "The established terminal statuses of a Codex MCP call" })
)
const tool = "get_briefing"
const name = "agent-briefings"
const isBriefingCall = (input: RolloutResponse) =>
  O.contains(`mcp__${name}__${tool}`)(input.name) ||
  O.contains(`mcp__agent_briefings__${tool}`)(input.name) ||
  (O.contains(tool)(input.name) &&
    (O.contains(`mcp__${name}`)(input.namespace) || O.contains("mcp__agent_briefings")(input.namespace)))

const responseBriefing = (output: unknown) => {
  const text = S.decodeUnknownOption(S.String)(output)
  if (O.isSome(text)) return briefingJson(text.value)
  const blocks = S.decodeUnknownOption(S.Array(RolloutText))(output)
  return O.flatMap(blocks, (items) =>
    A.findFirst(items, (block) => (block.type === "input_text" ? briefingJson(block.text) : O.none()))
  )
}

const readRollout = (rollout: ReadonlyArray<TranscriptPart>) => {
  const frames = Iterable.scan(
    rollout,
    { next: 0, complete: true, entries: A.empty<O.Option.Value<ReturnType<typeof line>>>() },
    (state, { segment, bytes }) => {
      if (!Cursor.guards.Bytes(segment.cursor)) return { ...state, complete: false, entries: [] }
      const decoded = decodeEvidenceText(bytes)
      const aligned = state.complete && segment.cursor.from === state.next
      if (O.isNone(decoded)) return { next: segment.cursor.to, complete: false, entries: [] }
      const lines = A.filter(Str.split(decoded.value, "\n"), (record) => Str.isNonEmpty(Str.trim(record)))
      const parsed = A.map(lines, (record) => line(record))
      return {
        next: segment.cursor.to,
        complete: aligned && A.every(parsed, O.isSome),
        entries: A.getSomes(parsed)
      }
    }
  )
  const parsed = A.fromIterable(frames)
  return {
    entries: A.flatMap(parsed, (frame) => frame.entries),
    complete: A.last(parsed).pipe(
      O.map((frame) => frame.complete),
      O.getOrElse(() => true)
    )
  }
}

const completionSubject = (payload: unknown) => {
  const event = S.decodeUnknownOption(RolloutEvent)(payload)
  return O.flatMap(event, ({ type, item }) =>
    type === "item_completed" &&
    item.type === "McpToolCall" &&
    item.server === name &&
    item.tool === tool &&
    !RolloutMcpStatus.is.failed(item.status)
      ? O.some(
          RolloutMcpStatus.is.completed(item.status) &&
            O.exists(item.result, ({ isError }) => !O.contains(true)(isError))
            ? decodeSubject(item.arguments)
            : O.none()
        )
      : O.none()
  )
}

const responseSubjects = (payloads: ReadonlyArray<unknown>) => {
  const parsed = A.map(payloads, (payload) => S.decodeUnknownOption(RolloutResponse)(payload))
  const items = A.getSomes(parsed)
  const outputs = HashMap.fromIterable(
    A.flatMap(items, (record) =>
      record.type === "function_call_output"
        ? O.all({ id: record.call_id, output: record.output }).pipe(
            O.map(({ id, output }) => [id, output] as const),
            O.toArray
          )
        : []
    )
  )
  const reads = A.map(
    A.filter(items, (record) => record.type === "function_call" && isBriefingCall(record)),
    (record) => {
      const input = O.flatMap(record.arguments, briefingSubjectJson)
      const result = record.call_id.pipe(
        O.flatMap((id) => HashMap.get(outputs, id)),
        O.flatMap(responseBriefing)
      )
      return O.filter(input, (subject) => O.exists(result, ({ subject: returned }) => sameSubject(subject, returned)))
    }
  )
  return { reads, complete: A.every(parsed, O.isSome) }
}

/**
 * Project briefing subjects from Codex's recorded rollout, with gaps kept explicit.
 *
 * @category converting
 */
export const codexBriefingReads = (input: {
  readonly id: string
  readonly rollout: ReadonlyArray<TranscriptPart>
}): O.Option<SessionBriefingReads> => {
  const { entries, complete } = readRollout(input.rollout)
  const headers = A.filter(entries, ({ type }) => type === "session_meta")
  if (
    A.isReadonlyArrayEmpty(headers) ||
    !A.every(headers, ({ payload }) =>
      O.exists(S.decodeUnknownOption(RolloutOwner)(payload), ({ id }) => id === input.id)
    )
  )
    return O.none()
  const completions = A.getSomes(
    A.map(
      A.filter(entries, ({ type }) => type === "event_msg"),
      ({ payload }) => completionSubject(payload)
    )
  )
  const response = responseSubjects(
    A.map(
      A.filter(entries, ({ type }) => type === "response_item"),
      ({ payload }) => payload
    )
  )
  return SessionBriefingReads.makeOption({
    subjects: A.dedupeWith(A.getSomes([...completions, ...response.reads]), sameSubject),
    complete: complete && response.complete && A.every(completions, O.isSome) && A.every(response.reads, O.isSome)
  })
}
