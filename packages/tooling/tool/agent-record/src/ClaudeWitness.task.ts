/**
 * Keep the evidence and parser version on every row, including a line that cannot be interpreted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { BriefingSubject, SessionBriefingReads } from "@beep/agent-record-model/Briefing"
import type { Sha256 } from "@beep/agent-record-model/Common"
import { KnownFlag, KnownText, UnknownSetting } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { Cursor } from "@beep/agent-record-model/Evidence"
import type { WitnessRow } from "@beep/agent-record-model/Witness"
import {
  ParserVersion,
  RunSettings,
  SessionKey,
  Usage,
  WitnessCompaction,
  WitnessModelCall,
  WitnessSession,
  WitnessSkillUse,
  WitnessSpawn,
  WitnessToolCall,
  WitnessTurn,
  WitnessUnread,
  WitnessWait
} from "@beep/agent-record-model/Witness"

import type { TranscriptLine as Line, ProgressLine } from "./ClaudeTranscript.schema.ts"
import {
  isAssistant,
  readProgress,
  readSpawn,
  readTranscriptLine,
  readUsage,
  roleOf
} from "./ClaudeTranscript.schema.ts"

const parsedBy = ParserVersion.make("claude-code@2")
const unknown = UnknownSetting.make({})
const text = (value: string | undefined) => (value === undefined ? unknown : KnownText.make({ value }))
const flag = (value: boolean | undefined) => (value === undefined ? unknown : KnownFlag.make({ value }))

/**
 * A segment whose bytes have been read or whose read failed.
 *
 * @category models
 */
export interface TranscriptPart {
  readonly segment: Segment
  readonly bytes: O.Option<Uint8Array>
}

/**
 * A partition and the rows that belong to its UTC day.
 *
 * @category models
 */
export interface DatedRows {
  readonly day: string
  readonly rows: ReadonlyArray<WitnessRow>
  readonly firstRecordEvidence?: Sha256
  readonly identityEvidence?: ReadonlyArray<Sha256>
}

type Progress = { readonly line: ProgressLine; readonly segment: Segment }
type Entry = { readonly line: Line; readonly segment: Segment }

const blocks = (line: Line) => (typeof line.message?.content === "object" ? line.message.content : [])
const keyOf = (entry: Entry) => {
  const child = /\/agent-([^/]+)\.jsonl$/.exec(entry.segment.file)?.[1]
  if (child !== undefined) return child
  if (entry.line.sessionId !== undefined) return entry.line.sessionId
  const stem = Str.replace(/\.jsonl$/, "")(entry.segment.file)
  return Str.isNonEmpty(stem) ? stem : entry.segment.file
}

type ParsedLine = { readonly row: WitnessRow } | { readonly entry: Entry } | { readonly progress: Progress }

const readPart = ({ segment, bytes }: TranscriptPart): ReadonlyArray<ParsedLine> => {
  const unread = (reason: string): ParsedLine => ({
    row: WitnessUnread.make({
      parsedBy,
      evidence: [segment.sha256],
      harness: segment.source.harness,
      file: segment.file,
      reason
    })
  })
  if (O.isNone(bytes)) return [unread("segment missing, unreadable or inconsistent with its digest")]
  if (segment.source.harness !== "ClaudeCode" || !Str.endsWith(".jsonl")(segment.file))
    return [unread("unsupported evidence format")]

  const decoder = new TextDecoder("utf-8", { fatal: true })
  const buffer = bytes.value
  const read = ({
    start,
    end,
    lineNumber
  }: {
    readonly start: number
    readonly end: number
    readonly lineNumber: number
  }) => {
    const raw = Result.try(() => decoder.decode(buffer.subarray(start, end)))
    if (Result.isFailure(raw)) return O.some(unread(`line ${lineNumber}: invalid UTF-8`))
    const line = readTranscriptLine(raw.success)
    if (O.isSome(line)) return O.some({ entry: { line: line.value, segment } })
    const update = readProgress(raw.success)
    if (O.isNone(update)) return O.some(unread(`line ${lineNumber}: invalid or unsupported Claude Code record`))
    return update.value.data.cached === true ? O.none() : O.some({ progress: { line: update.value, segment } })
  }
  const lines = Iterable.unfold({ start: 0, lineNumber: 1 }, ({ start, lineNumber }) => {
    if (lineNumber > 1 && start >= buffer.length) return O.none()
    let end = start
    while (end < buffer.length && buffer[end] !== 10) end += 1
    return O.some([read({ start, end, lineNumber }), { start: end + 1, lineNumber: lineNumber + 1 }])
  })
  return A.fromIterable(Iterable.getSomes(lines))
}

const spawnTools: ReadonlyArray<string> = ["Agent", "Task", "Workflow"]
const isSpawn = (name: string | undefined) => name !== undefined && A.contains(spawnTools, name)
const messageIdWithUsage = (line: Line) =>
  isAssistant(line) && O.isSome(readUsage(line.message?.usage)) ? line.message?.id : undefined

const indexCalls = (entries: ReadonlyArray<Entry>) =>
  A.reduce(
    entries,
    {
      calls: HashSet.empty<string>(),
      results: HashMap.empty<string, Entry & { readonly failed: boolean | undefined }>(),
      modelCalls: HashMap.empty<string, number>()
    },
    (index, entry, turn) => {
      const id = messageIdWithUsage(entry.line)
      return A.reduce(
        blocks(entry.line),
        id === undefined ? index : { ...index, modelCalls: HashMap.set(index.modelCalls, id, turn) },
        (current, block) => {
          if (block.type === "tool_use" && block.id !== undefined && isSpawn(block.name))
            return { ...current, calls: HashSet.add(current.calls, block.id) }
          if (block.type === "tool_result" && block.tool_use_id !== undefined)
            return {
              ...current,
              results: HashMap.set(current.results, block.tool_use_id, { ...entry, failed: block.is_error })
            }
          return current
        }
      )
    }
  )

const briefingsRead = (input: {
  readonly entries: ReadonlyArray<Entry>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly complete: boolean
}) => {
  const calls = A.flatMap(input.entries, (entry: Entry) =>
    isAssistant(entry.line)
      ? A.filter(
          blocks(entry.line),
          (block) => block.type === "tool_use" && block.name === "mcp__agent-briefings__get_briefing"
        )
      : []
  )
  const [complete, subjects] = A.mapAccum(calls, input.complete, (complete, block) => {
    const result = O.flatMap(O.fromUndefinedOr(block.id), (id) => HashMap.get(input.results, id))
    if (O.isNone(result)) return [false, O.none<BriefingSubject>()]
    if (result.value.failed === true) return [complete, O.none<BriefingSubject>()]
    const subject = BriefingSubject.decodeUnknownOption(block.input)
    return [complete && O.isSome(subject), subject]
  })
  return SessionBriefingReads.make({
    subjects: A.dedupeWith(A.getSomes(subjects), BriefingSubject.equivalence),
    complete
  })
}

const describeSession = ({
  entries,
  parts
}: {
  readonly entries: A.NonEmptyReadonlyArray<Entry>
  readonly parts: A.NonEmptyReadonlyArray<TranscriptPart>
}) => {
  const first = A.headNonEmpty(parts).segment
  const head = A.headNonEmpty(entries)
  const session = SessionKey.make({ harness: "ClaudeCode", sessionId: keyOf(head) })
  const startedAt = A.reduce(entries, head.line.timestamp, (earliest, { line }) =>
    DateTime.min(earliest, line.timestamp)
  )
  const recorded = <T>(pick: (line: Line) => T | undefined) =>
    A.findFirst(entries, ({ line }) => O.fromUndefinedOr(pick(line)))
  const textField = (pick: (line: Line) => string | undefined) =>
    O.match(recorded(pick), { onNone: () => unknown, onSome: text })
  const flagField = (pick: (line: Line) => boolean | undefined) =>
    O.match(recorded(pick), { onNone: () => unknown, onSome: flag })
  return WitnessSession.make({
    session,
    writer: first.writer,
    repository: first.source.repository,
    root: first.source.root,
    file: first.file,
    startedAt,
    worktree: textField((line) => line.cwd),
    branch: textField((line) => line.gitBranch),
    evidence: A.dedupe(A.map(parts, (p) => p.segment.sha256)),
    parsedBy,
    settings: RunSettings.make({
      modelAsked: textField((l) => l.requestedModel),
      modelAnswered: textField((l) => l.message?.model),
      effort: textField((l) => l.effort),
      ultracode: flagField((l) => l.ultracode),
      fastMode: flagField((l) => l.fastMode),
      harnessVersion: textField((l) => l.version),
      route: textField((l) => l.route)
    })
  })
}

type Event = Pick<WitnessTurn, "session" | "turn" | "at" | "evidence" | "parsedBy">
const waitRow = ({
  base,
  evidence,
  result,
  unread
}: {
  readonly base: Event
  readonly evidence: Event["evidence"]
  readonly result: O.Option<Entry>
  readonly unread: (reason: string) => WitnessUnread
}): WitnessRow =>
  O.isNone(result) || DateTime.isLessThan(result.value.line.timestamp, base.at)
    ? unread(`turn ${base.turn}: question lacks a dated answer`)
    : WitnessWait.make({ ...base, evidence, waited: DateTime.distance(base.at, result.value.line.timestamp) })

const spawnRows = ({
  base,
  evidence,
  updates,
  result,
  agentType,
  unread
}: {
  readonly base: Event
  readonly evidence: Event["evidence"]
  readonly updates: ReadonlyArray<Progress> | undefined
  readonly result: O.Option<Entry>
  readonly agentType: string | undefined
  readonly unread: (reason: string) => WitnessUnread
}): ReadonlyArray<WitnessRow> => {
  const child = O.flatMap(result, (found) => readSpawn(found.line.toolUseResult))
  const found =
    updates === undefined ? [] : A.dedupeWith(updates, (a, b) => a.line.data.agentId === b.line.data.agentId)
  const rows = A.map(found, (update) =>
    WitnessSpawn.make({
      ...base,
      at: update.line.timestamp,
      child: update.line.data.agentId,
      agentType: text(update.line.data.agentType),
      evidence: A.dedupe([...base.evidence, update.segment.sha256] as const)
    })
  )
  if (O.isNone(child))
    return A.isReadonlyArrayEmpty(rows) ? [unread(`turn ${base.turn}: spawn lacks a recorded child ID`)] : rows
  if (A.some(found, (update) => update.line.data.agentId === child.value.agentId)) return rows
  return A.append(
    rows,
    WitnessSpawn.make({ ...base, evidence, child: child.value.agentId, agentType: text(agentType) })
  )
}

const skillUse = ({
  block,
  base,
  unread
}: {
  readonly block: ReturnType<typeof blocks>[number]
  readonly base: Event
  readonly unread: (reason: string) => WitnessUnread
}) =>
  O.match(O.fromUndefinedOr(block.input?.skill), {
    onNone: () => unread(`turn ${base.turn}: Skill lacks skill name`),
    onSome: (skill) => WitnessSkillUse.make({ ...base, skill })
  })

const toolRows = ({
  line,
  segment,
  base,
  results,
  children,
  unread
}: {
  readonly line: Line
  readonly segment: Segment
  readonly base: Event
  readonly children: Readonly<R.ReadonlyRecord.GroupByResult<string, A.NonEmptyReadonlyArray<Progress>>>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly unread: (reason: string) => WitnessUnread
}): ReadonlyArray<WitnessRow> =>
  A.fromIterable(
    Iterable.flatMap(
      Iterable.filter(blocks(line), (block) => block.type === "tool_use"),
      (block): ReadonlyArray<WitnessRow> => {
        const { name, id } = block
        if (id === undefined || name === undefined) return [unread(`turn ${base.turn}: tool use lacks name or ID`)]
        const result = HashMap.get(results, id)
        const evidence = O.match(result, {
          onNone: () => base.evidence,
          onSome: (found) => [segment.sha256, found.segment.sha256] as const
        })
        const call = WitnessToolCall.make({
          ...base,
          evidence,
          tool: name,
          failed: O.match(result, { onNone: () => unknown, onSome: (found) => flag(found.failed) })
        })
        if (name === "Skill") return [call, skillUse({ block, base, unread })]
        if (isSpawn(name))
          return [
            call,
            ...spawnRows({
              base,
              evidence,
              updates: children[id],
              result,
              agentType: block.input?.subagent_type,
              unread
            })
          ]
        if (name === "AskUserQuestion") return [call, waitRow({ base, evidence, result, unread })]
        return [call]
      }
    )
  )

/**
 * Parse one transcript in capture offset order, resolving tool results by the harness call ID.
 *
 * @category converting
 */
export const parseTranscript = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const parsed = A.flatMap(parts, readPart)
  const unreadParts = A.flatMap(parsed, (line) => ("row" in line ? [line.row] : []))
  const entries = A.flatMap(parsed, (line) => ("entry" in line ? [line.entry] : []))
  const updates = A.flatMap(parsed, (line) => ("progress" in line ? [line.progress] : []))
  const { results, modelCalls, calls } = indexCalls(entries)
  const orphanRows = A.map(
    A.filter(updates, (entry) => !HashSet.has(calls, entry.line.parentToolUseID)),
    (update) =>
      WitnessUnread.make({
        file: update.segment.file,
        harness: update.segment.source.harness,
        parsedBy,
        evidence: [update.segment.sha256],
        reason: "child progress has no matching parent tool call"
      })
  )
  const children = A.groupBy(updates, (update) => update.line.parentToolUseID)
  if (!A.isArrayNonEmpty(entries))
    return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: [...unreadParts, ...orphanRows] }
  const gap = A.reduce(parts, O.some(0), (next, { segment }) =>
    Cursor.guards.Bytes(segment.cursor) && O.contains(segment.cursor.from)(next) ? O.some(segment.cursor.to) : O.none()
  )
  const sessionRow = WitnessSession.make(
    Struct.assign(describeSession({ entries, parts }), {
      briefingReads: O.some(
        briefingsRead({
          entries,
          results,
          complete: O.isSome(gap) && A.isReadonlyArrayEmpty(unreadParts)
        })
      )
    })
  )
  const { session, startedAt } = sessionRow
  const turns = A.flatMap(entries, ({ line, segment }, turn): ReadonlyArray<WitnessRow> => {
    const base = { session, turn, parsedBy, evidence: [segment.sha256] as const, at: line.timestamp }
    const unread = (reason: string) =>
      WitnessUnread.make({ ...base, harness: session.harness, file: segment.file, reason })
    const turnRow = WitnessTurn.make({ ...base, role: roleOf(line) })
    const compaction = line.subtype === "compact_boundary" ? [WitnessCompaction.make(base)] : []
    const model = (): ReadonlyArray<WitnessRow> => {
      if (!isAssistant(line)) return []
      const msg = line.message
      const usage = readUsage(msg?.usage)
      if (msg === undefined || O.isNone(usage)) return [unread(`turn ${turn}: model usage missing`)]
      if (msg.id !== undefined && !modelCalls.pipe(HashMap.get(msg.id), O.contains(turn))) return []
      return [
        WitnessModelCall.make({
          ...base,
          model: text(msg.model),
          effort: text(line.effort),
          usage: Usage.make({
            input: usage.value.input_tokens,
            output: usage.value.output_tokens,
            cacheRead: usage.value.cache_read_input_tokens,
            cacheWrite: usage.value.cache_creation_input_tokens
          })
        })
      ]
    }
    return [turnRow, ...compaction, ...model(), ...toolRows({ line, segment, base, results, children, unread })]
  })
  return {
    day: DateTime.formatIsoDateUtc(startedAt),
    rows: [...unreadParts, ...orphanRows, sessionRow, ...turns],
    firstRecordEvidence: A.headNonEmpty(entries).segment.sha256,
    identityEvidence: A.dedupe(
      A.flatMap(entries, (entry) => (entry.line.sessionId === session.sessionId ? [entry.segment.sha256] : []))
    )
  }
}
