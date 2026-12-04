/**
 * Keep the evidence and parser version on every row, including a line that cannot be interpreted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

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

/** A segment whose bytes have been read or whose read failed. */
export interface TranscriptPart {
  readonly segment: Segment
  readonly bytes: O.Option<Uint8Array>
}

/** A partition and the rows that belong to its UTC day. */
export interface DatedRows {
  readonly day: string
  readonly rows: ReadonlyArray<WitnessRow>
  readonly firstRecordEvidence?: Sha256
  readonly identityEvidence?: ReadonlyArray<Sha256>
}

type Progress = { readonly line: ProgressLine; readonly segment: Segment }
type Entry = { readonly line: Line; readonly segment: Segment }

const indexed = <T>(values: ReadonlyArray<T>) => A.map(values, (value, index) => [index, value] as const)
const blocks = (line: Line) => (typeof line.message?.content === "object" ? line.message.content : [])
const keyOf = (entry: Entry) => {
  const child = /\/agent-([^/]+)\.jsonl$/.exec(entry.segment.file)?.[1]
  if (child !== undefined) return child
  if (entry.line.sessionId !== undefined) return entry.line.sessionId
  const stem = Str.replace(/\.jsonl$/, "")(entry.segment.file)
  return Str.isNonEmpty(stem) ? stem : entry.segment.file
}

const readPart = ({ segment, bytes }: TranscriptPart) => {
  const rows = MutableList.make<WitnessRow>()
  const entries = MutableList.make<Entry>()
  const progress = MutableList.make<Progress>()
  const unread = (reason: string) =>
    MutableList.append(
      rows,
      WitnessUnread.make({
        parsedBy,
        evidence: [segment.sha256],
        harness: segment.source.harness,
        file: segment.file,
        reason
      })
    )
  if (O.isNone(bytes)) {
    unread("segment missing, unreadable or inconsistent with its digest")
    return { rows, entries, progress }
  }
  if (segment.source.harness !== "ClaudeCode" || !Str.endsWith(".jsonl")(segment.file)) {
    unread("unsupported evidence format")
    return { rows, entries, progress }
  }
  let lineNumber = 0
  const recordLine = (raw: Result.Result<string, unknown>) => {
    lineNumber++
    if (Result.isFailure(raw)) unread(`line ${lineNumber}: invalid UTF-8`)
    else {
      const line = readTranscriptLine(raw.success)
      if (O.isSome(line)) MutableList.append(entries, { line: line.value, segment })
      else {
        const update = readProgress(raw.success)
        if (O.isNone(update)) unread(`line ${lineNumber}: invalid or unsupported Claude Code record`)
        else if (update.value.data.cached !== true) MutableList.append(progress, { line: update.value, segment })
      }
    }
  }
  const decoder = new TextDecoder("utf-8", { fatal: true })
  const buffer = bytes.value
  let start = 0
  do {
    let end = start
    while (end < buffer.length && buffer[end] !== 10) end++
    const raw = Result.try(() => decoder.decode(buffer.subarray(start, end)))
    recordLine(raw)
    start = end + 1
  } while (start < buffer.length)
  return { rows, entries, progress }
}

const spawnTools: ReadonlyArray<string> = ["Agent", "Task", "Workflow"]
const isSpawn = (name: string | undefined) => name !== undefined && A.contains(spawnTools, name)
const messageIdWithUsage = (line: Line) =>
  isAssistant(line) && O.isSome(readUsage(line.message?.usage)) ? line.message?.id : undefined

const indexCalls = (entries: ReadonlyArray<Entry>) => {
  let calls = HashSet.empty<string>()
  let results = HashMap.empty<string, Entry & { readonly failed: boolean | undefined }>()
  let modelCalls = HashMap.empty<string, number>()
  for (const [turn, entry] of indexed(entries)) {
    const id = messageIdWithUsage(entry.line)
    if (id !== undefined) modelCalls = HashMap.set(modelCalls, id, turn)
    for (const block of blocks(entry.line)) {
      if (block.type === "tool_use" && block.id !== undefined && isSpawn(block.name))
        calls = HashSet.add(calls, block.id)
      if (block.type === "tool_result" && block.tool_use_id !== undefined)
        results = HashMap.set(results, block.tool_use_id, { ...entry, failed: block.is_error })
    }
  }
  return { results, modelCalls, calls }
}

const briefingsRead = (input: {
  readonly entries: ReadonlyArray<Entry>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly complete: boolean
}) => {
  let complete = input.complete
  const subjects = A.empty<BriefingSubject>()
  const briefing = S.decodeUnknownOption(BriefingSubject)
  const calls = A.flatMap(input.entries, (entry: Entry) =>
    isAssistant(entry.line)
      ? A.filter(
          blocks(entry.line),
          (block) => block.type === "tool_use" && block.name === "mcp__agent-briefings__get_briefing"
        )
      : []
  )
  for (const block of calls) {
    const result = O.flatMap(O.fromUndefinedOr(block.id), (id) => HashMap.get(input.results, id))
    if (O.isNone(result)) {
      complete = false
      continue
    }
    if (result.value.failed === true) continue
    const subject = briefing(block.input)
    if (O.isNone(subject)) complete = false
    else subjects.push(subject.value)
  }
  return SessionBriefingReads.make({ subjects: A.dedupeWith(subjects, S.toEquivalence(BriefingSubject)), complete })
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
const appendWait = ({
  base,
  evidence,
  result,
  rows,
  unread
}: {
  readonly base: Event
  readonly evidence: Event["evidence"]
  readonly result: O.Option<Entry>
  readonly rows: MutableList.MutableList<WitnessRow>
  readonly unread: (reason: string) => void
}) => {
  if (O.isNone(result) || DateTime.isLessThan(result.value.line.timestamp, base.at)) {
    unread(`turn ${base.turn}: question lacks a dated answer`)
    return
  }
  MutableList.append(
    rows,
    WitnessWait.make({
      ...base,
      evidence,
      waited: Duration.millis(DateTime.toEpochMillis(result.value.line.timestamp) - DateTime.toEpochMillis(base.at))
    })
  )
}

const appendSpawns = ({
  base,
  evidence,
  updates,
  result,
  agentType,
  rows,
  unread
}: {
  readonly base: Event
  readonly evidence: Event["evidence"]
  readonly updates: ReadonlyArray<Progress> | undefined
  readonly result: O.Option<Entry>
  readonly agentType: string | undefined
  readonly rows: MutableList.MutableList<WitnessRow>
  readonly unread: (reason: string) => void
}) => {
  const child = O.flatMap(result, (found) => readSpawn(found.line.toolUseResult))
  const found =
    updates === undefined ? [] : A.dedupeWith(updates, (a, b) => a.line.data.agentId === b.line.data.agentId)
  for (const update of found)
    MutableList.append(
      rows,
      WitnessSpawn.make({
        ...base,
        at: update.line.timestamp,
        child: update.line.data.agentId,
        agentType: text(update.line.data.agentType),
        evidence: A.dedupe([...base.evidence, update.segment.sha256] as const)
      })
    )
  if (O.isSome(child)) {
    if (!A.some(found, (update) => update.line.data.agentId === child.value.agentId))
      MutableList.append(
        rows,
        WitnessSpawn.make({
          ...base,
          evidence,
          child: child.value.agentId,
          agentType: text(agentType)
        })
      )
  } else if (A.isReadonlyArrayEmpty(found)) unread(`turn ${base.turn}: spawn lacks a recorded child ID`)
}

const appendTools = ({
  line,
  segment,
  base,
  results,
  children,
  rows,
  unread
}: {
  readonly line: Line
  readonly segment: Segment
  readonly base: Event
  readonly children: Readonly<Record<string, ReadonlyArray<Progress>>>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly rows: MutableList.MutableList<WitnessRow>
  readonly unread: (reason: string) => void
}) => {
  const turn = base.turn
  for (const block of A.filter(blocks(line), (entry) => entry.type === "tool_use")) {
    if (block.name === undefined || block.id === undefined) {
      unread(`turn ${turn}: tool use lacks name or ID`)
      continue
    }
    const result = HashMap.get(results, block.id)
    const evidence = O.match(result, {
      onNone: () => base.evidence,
      onSome: (found) => [segment.sha256, found.segment.sha256] as const
    })
    MutableList.append(
      rows,
      WitnessToolCall.make({
        ...base,
        evidence,
        tool: block.name,
        failed: O.match(result, { onNone: () => unknown, onSome: (found) => flag(found.failed) })
      })
    )
    if (block.name === "Skill")
      O.match(O.fromUndefinedOr(block.input?.skill), {
        onNone: () => unread(`turn ${turn}: Skill lacks skill name`),
        onSome: (skill) => {
          MutableList.append(rows, WitnessSkillUse.make({ ...base, skill }))
        }
      })
    if (isSpawn(block.name)) {
      appendSpawns({
        base,
        evidence,
        updates: children[block.id],
        result,
        agentType: block.input?.subagent_type,
        rows,
        unread
      })
    }
    if (block.name === "AskUserQuestion") appendWait({ base, evidence, result, rows, unread })
  }
}

/** Parse one transcript in capture offset order, resolving tool results by the harness call ID. */
export const parseTranscript = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const parsed = A.map(parts, readPart)
  const rows = MutableList.make<WitnessRow>()
  const unreadParts = A.flatMap(parsed, (part) => MutableList.takeAll(part.rows))
  MutableList.appendAll(rows, unreadParts)
  const entries = A.flatMap(parsed, (p) => MutableList.takeAll(p.entries))
  const updates = A.flatMap(parsed, (part) => MutableList.takeAll(part.progress))
  const { results, modelCalls, calls } = indexCalls(entries)
  for (const update of A.filter(updates, (entry) => !HashSet.has(calls, entry.line.parentToolUseID)))
    MutableList.append(
      rows,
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
    return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: MutableList.takeAll(rows) }
  const gap = A.reduce(parts, O.some(0), (next, { segment }) =>
    Cursor.guards.Bytes(segment.cursor) && O.contains(segment.cursor.from)(next) ? O.some(segment.cursor.to) : O.none()
  )
  const sessionRow = WitnessSession.make({
    ...describeSession({ entries, parts }),
    briefingReads: O.some(
      briefingsRead({
        entries,
        results,
        complete: O.isSome(gap) && A.isReadonlyArrayEmpty(unreadParts)
      })
    )
  })
  const { session, startedAt } = sessionRow
  MutableList.append(rows, sessionRow)
  for (const [turn, { line, segment }] of indexed(entries)) {
    const base = { session, turn, parsedBy, evidence: [segment.sha256] as const, at: line.timestamp }
    const unread = (reason: string) =>
      MutableList.append(rows, WitnessUnread.make({ ...base, harness: session.harness, file: segment.file, reason }))
    MutableList.append(
      rows,
      WitnessTurn.make({
        ...base,
        role: roleOf(line)
      })
    )
    if (line.subtype === "compact_boundary") MutableList.append(rows, WitnessCompaction.make(base))
    const msg = line.message
    if (isAssistant(line)) {
      const usage = readUsage(msg?.usage)
      if (msg === undefined || O.isNone(usage)) unread(`turn ${turn}: model usage missing`)
      else if (msg.id === undefined || O.contains(turn)(HashMap.get(modelCalls, msg.id))) {
        MutableList.append(
          rows,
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
        )
      }
    }
    appendTools({ line, segment, base, results, children, rows, unread })
  }
  return {
    day: DateTime.formatIsoDateUtc(startedAt),
    rows: MutableList.takeAll(rows),
    firstRecordEvidence: A.headNonEmpty(entries).segment.sha256,
    identityEvidence: A.dedupe(
      A.flatMap(entries, (entry) => (entry.line.sessionId === session.sessionId ? [entry.segment.sha256] : []))
    )
  }
}
