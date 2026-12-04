/**
 * Recognize successful calls to the configured briefing tool in captured Codex rollout events.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Briefing, BriefingSubject, SessionBriefingReads } from "@beep/agent-record-model/Briefing"
import { Cursor } from "@beep/agent-record-model/Evidence"

import type { TranscriptPart } from "./ClaudeWitness.task.ts"
import { decodeEvidenceText } from "./WitnessText.task.ts"

const line = S.fromJsonString(S.Struct({ type: S.String, payload: S.Unknown }))
const header = S.Struct({ id: S.String })
const item = S.Struct({
  type: S.String,
  name: S.OptionFromOptionalKey(S.String),
  namespace: S.OptionFromOptionalKey(S.String),
  call_id: S.String.pipe(S.NullOr, S.OptionFromOptionalKey),
  arguments: S.OptionFromOptionalKey(S.String),
  output: S.OptionFromOptionalKey(S.Unknown)
})
const progress = S.Struct({
  type: S.String,
  item: S.Struct({
    type: S.String,
    server: S.String,
    tool: S.String,
    status: S.String,
    arguments: S.Unknown,
    result: S.OptionFromOptionalKey(S.Struct({ isError: S.OptionFromOptionalKey(S.Boolean) }))
  })
})
const resultText = S.Struct({ type: S.String, text: S.String })
const briefingJson = S.decodeOption(S.fromJsonString(Briefing))
const briefingSubjectJson = S.decodeOption(S.fromJsonString(BriefingSubject))
const decodeSubject = S.decodeUnknownOption(BriefingSubject)
const sameSubject = S.toEquivalence(BriefingSubject)
const tool = "get_briefing"
const name = "agent-briefings"
const isBriefingCall = (input: typeof item.Type) =>
  O.contains(`mcp__${name}__${tool}`)(input.name) ||
  O.contains(`mcp__agent_briefings__${tool}`)(input.name) ||
  (O.contains(tool)(input.name) &&
    (O.contains(`mcp__${name}`)(input.namespace) || O.contains("mcp__agent_briefings")(input.namespace)))

const responseBriefing = (output: unknown) => {
  const text = S.decodeUnknownOption(S.String)(output)
  if (O.isSome(text)) return briefingJson(text.value)
  const blocks = S.decodeUnknownOption(S.Array(resultText))(output)
  return O.flatMap(blocks, (items) =>
    A.findFirst(items, (block) => (block.type === "input_text" ? briefingJson(block.text) : O.none()))
  )
}

const readRollout = (rollout: ReadonlyArray<TranscriptPart>) => {
  let complete = true
  let next = 0
  const entries = A.flatMap(rollout, ({ segment, bytes }) => {
    if (!Cursor.guards.Bytes(segment.cursor)) {
      complete = false
      return []
    }
    const decoded = decodeEvidenceText(bytes)
    if (segment.cursor.from !== next || O.isNone(decoded)) complete = false
    next = segment.cursor.to
    if (O.isNone(decoded)) return []
    const lines = A.filter(Str.split(decoded.value, "\n"), (record) => Str.isNonEmpty(Str.trim(record)))
    const parsed = A.map(lines, (record) => S.decodeOption(line)(record))
    if (A.some(parsed, O.isNone)) complete = false
    return A.getSomes(parsed)
  })
  return { entries, complete }
}

const completionSubject = (payload: unknown) => {
  const event = S.decodeUnknownOption(progress)(payload)
  return O.flatMap(event, ({ type, item }) =>
    type === "item_completed" &&
    item.type === "McpToolCall" &&
    item.server === name &&
    item.tool === tool &&
    item.status !== "failed"
      ? O.some(
          item.status === "completed" && O.exists(item.result, ({ isError }) => !O.contains(true)(isError))
            ? decodeSubject(item.arguments)
            : O.none()
        )
      : O.none()
  )
}

const responseSubjects = (payloads: ReadonlyArray<unknown>) => {
  const parsed = A.map(payloads, (payload) => S.decodeUnknownOption(item)(payload))
  const items = A.getSomes(parsed)
  const outputs = HashMap.fromIterable(
    A.flatMap(items, (record) =>
      record.type === "function_call_output"
        ? O.toArray(
            O.map(
              O.all({ id: O.flatMap(record.call_id, O.fromNullOr), output: record.output }),
              ({ id, output }) => [id, output] as const
            )
          )
        : []
    )
  )
  const reads = A.map(
    A.filter(items, (record) => record.type === "function_call" && isBriefingCall(record)),
    (record) => {
      const input = O.flatMap(record.arguments, briefingSubjectJson)
      const result = O.flatMap(record.call_id, O.fromNullOr).pipe(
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
    !A.every(headers, ({ payload }) => O.exists(S.decodeUnknownOption(header)(payload), ({ id }) => id === input.id))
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
