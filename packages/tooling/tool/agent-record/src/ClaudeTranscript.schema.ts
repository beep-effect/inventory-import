/**
 * Decode only the harness fields used by the Witness parser. Unrecognized records must remain visible as unread.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const text = S.optionalKey(S.String).pipe(
  S.decodeTo(S.optionalKey(S.NonEmptyString), {
    decode: SchemaGetter.transformOptional(O.filter(Str.isNonEmpty)),
    encode: SchemaGetter.passthrough()
  })
)
const flag = S.optionalKey(S.Boolean)
class RecordedUsage extends S.Opaque<RecordedUsage, { readonly brand: unique symbol }>()(
  S.Struct({
    input_tokens: S.Natural,
    output_tokens: S.Natural,
    cache_read_input_tokens: S.Natural,
    cache_creation_input_tokens: S.Natural
  }).pipe($I.annotate("RecordedUsage", { description: "The token counters on a Claude Code reply" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(RecordedUsage)
}
class ToolInput extends S.Opaque<ToolInput, { readonly brand: unique symbol }>()(
  S.Struct({ skill: text, subagent_type: text, kind: S.optionalKey(S.Unknown), name: S.optionalKey(S.Unknown) }).pipe(
    $I.annotate("ToolInput", { description: "The recorded skill, sub-agent type, or briefing subject" })
  )
) {}
class ContentBlock extends S.Opaque<ContentBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.NonEmptyString,
    id: text,
    tool_use_id: text,
    name: text,
    is_error: flag,
    input: S.optionalKey(ToolInput)
  }).pipe($I.annotate("ContentBlock", { description: "A message block with tool use and result identifiers" }))
) {}
class Message extends S.Opaque<Message, { readonly brand: unique symbol }>()(
  S.Struct({
    id: text,
    model: text,
    usage: S.optionalKey(S.Unknown),
    content: S.optionalKey(S.Union([S.String, S.Array(ContentBlock)]))
  }).pipe($I.annotate("Message", { description: "The recorded model and message blocks" }))
) {}
class SpawnResult extends S.Opaque<SpawnResult, { readonly brand: unique symbol }>()(
  S.Struct({ agentId: S.NonEmptyString }).pipe(
    $I.annotate("SpawnResult", { description: "A tool result that names its child" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(SpawnResult)
}
/** A tool's result can be as large as a file. Only the child that it names is kept, where it names one. */
const spawned = S.optionalKey(S.Unknown).pipe(
  S.decodeTo(S.optionalKey(SpawnResult), {
    decode: SchemaGetter.transformOptional(O.flatMap(SpawnResult.decodeUnknownOption)),
    encode: SchemaGetter.passthroughSubtype()
  })
)
class ChildProgress extends S.Opaque<ChildProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Claude Code writes these transcript progress types.
    type: S.Literals(["workflow_agent", "agent_progress"]),
    agentId: S.NonEmptyString,
    agentType: text,
    cached: flag
  }).pipe($I.annotate("ChildProgress", { description: "An identified child in a tool progress update" }))
) {}
class ProgressLine extends S.Opaque<ProgressLine, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: Claude Code writes this transcript record type.
    type: S.Literal("progress"),
    parentToolUseID: S.NonEmptyString,
    timestamp: S.DateTimeUtcFromString,
    data: ChildProgress
  }).pipe($I.annotate("ProgressLine", { description: "Child activity tied to its parent tool call" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(ProgressLine)
}
/**
 * Read a child update separately from the conversation's turns.
 *
 * @category converting
 */
export const readProgress = (input: unknown) => ProgressLine.decodeUnknownOption(input)
/**
 * Child activity tied to its parent tool call
 *
 * @category models
 */
export type { ProgressLine }
// literal-case: Claude Code writes these transcript roles.
const Role = LiteralKit(["user", "assistant", "system"])
class TranscriptLine extends S.Opaque<TranscriptLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: Role,
    timestamp: S.DateTimeUtcFromString,
    sessionId: text,
    subtype: text,
    cwd: text,
    gitBranch: text,
    version: text,
    requestedModel: text,
    effort: text,
    fastMode: flag,
    ultracode: flag,
    route: text,
    message: S.optionalKey(Message),
    toolUseResult: spawned
  }).pipe($I.annotate("TranscriptLine", { description: "One dated record of a Claude Code transcript" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(TranscriptLine)

  static readonly role = (line: TranscriptLine) =>
    Role.match(line.type, {
      user: () => "Person" as const,
      assistant: () => "Agent" as const,
      system: () => "System" as const
    })

  static readonly isAssistant = (line: TranscriptLine) => Role.is.assistant(line.type)
}
/**
 * The sender the harness recorded on a transcript line.
 *
 * @category converting
 */
export const roleOf = TranscriptLine.role
/**
 * An assistant message can carry a model call.
 *
 * @category predicates
 */
export const isAssistant = TranscriptLine.isAssistant

/**
 * One dated record of a Claude Code transcript
 *
 * @category models
 */
export type { TranscriptLine }
/**
 * Read a dated transcript record without retaining unrelated fields.
 *
 * @category converting
 */
export const readTranscriptLine = (input: unknown) => TranscriptLine.decodeUnknownOption(input)
/**
 * A partial usage record leaves the call unread while its tool events remain usable.
 *
 * @category converting
 */
export const readUsage = (input: unknown) => RecordedUsage.decodeUnknownOption(input)

const name = S.OptionFromOptionalKey(S.NonEmptyString)
class LineName extends S.Opaque<LineName, { readonly brand: unique symbol }>()(
  S.Struct({
    uuid: name,
    sessionId: name,
    requestSessionId: name,
    forkedFrom: S.OptionFromOptionalKey(S.Struct({ sessionId: S.NonEmptyString, messageUuid: name }))
  }).pipe(
    $I.annotate("LineName", {
      description: "The keys of a transcript line that tell it from every other, and its source"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(LineName)
}
/**
 * The keys of a transcript line that tell it from every other, and its source
 *
 * @category models
 */
export type { LineName }
/**
 * Read how a line of any kind is named. A line that names itself in no known way has none.
 *
 * @category converting
 */
export const readName = (input: unknown) => LineName.decodeUnknownOption(input)
