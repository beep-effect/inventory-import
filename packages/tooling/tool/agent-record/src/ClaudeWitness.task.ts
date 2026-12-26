/**
 * Keep the evidence and parser version on every row, including a line that cannot be interpreted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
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
import { UnknownValue } from "@beep/schema/Wire"

import { SignLine } from "./ClaudeLine.schema.ts"
import type { Spoken } from "./ClaudeMessages.rules.ts"
import { spokenIn } from "./ClaudeMessages.rules.ts"
import type { TranscriptLine as Line, LineName, ProgressLine } from "./ClaudeTranscript.schema.ts"
import {
  isAssistant,
  readName,
  readProgress,
  readTranscriptLine,
  readUsage,
  roleOf
} from "./ClaudeTranscript.schema.ts"
import type { Copies } from "./CopiedLines.rules.ts"
import { CopyFate, noCopies } from "./CopiedLines.rules.ts"

const parsedBy = ParserVersion.make("claude-code@3")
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
type Entry = {
  readonly line: Line
  readonly segment: Segment
  /** The place among all dated lines of the file, whether they count or not. */
  readonly turn: number
  /** Whether the line was written in this file. A copy that counts here for want of its source was not. */
  readonly isWrittenHere: boolean
  /** Whether the line counts in this file. A copy of a line that another file holds does not. */
  readonly isOwn: boolean
  /** Whether the cost of the answer counts in this file. That can be so where the line does not, or the reverse. */
  readonly isPaid: boolean
}

const blocks = (line: Line) => (typeof line.message?.content === "object" ? line.message.content : [])
const keyOf = ({ line, segment: { file } }: Entry) => {
  const child = /\/agent-([^/]+)\.jsonl$/.exec(file)?.[1]
  if (child !== undefined) return child
  // A copy of another session begins with lines that can name that one, so a session is known by its file. A sub-agent's
  // file beside its session's is known by the session that its lines name.
  if (/\/|^agent-/.test(file) && line.sessionId !== undefined) return line.sessionId
  const stem = Str.replace(/\.jsonl$/, "")(file)
  return Str.isNonEmpty(stem) ? stem : file
}

type Held =
  | { readonly row: WitnessRow }
  | { readonly line: Line }
  | { readonly progress: ProgressLine }
  | { readonly nothing: true }

/**
 * A line of a transcript at the moment it is read, with everything in it. It can be large, so it is not to be held
 *
 * @category models
 */
export interface ParsedLine {
  readonly segment: Segment
  /** Where the line stands in its opened segment, unless no line of the segment could be read. */
  readonly bytes: O.Option<{ readonly from: number; readonly length: number }>
  /** The line as plain data, where it is JSON. */
  readonly record: O.Option<unknown>
  readonly name: O.Option<LineName>
  readonly held: Held
}

/**
 * What is kept of a line of a transcript once it was read
 *
 * @category models
 */
export interface ReadLine extends Omit<ParsedLine, "record"> {
  readonly spoken: O.Option<Spoken>
  /**
   * Whether nothing can be told of what the line says. A record of another kind says nothing, and is not unread. One of
   * a known kind that does not decode is, as broken JSON is.
   */
  readonly isUnread: boolean
}

const readPart = ({ segment, bytes }: TranscriptPart): Iterable<ParsedLine> => {
  const unread = (reason: string): ParsedLine => ({
    segment,
    bytes: O.none(),
    record: O.none(),
    name: O.none(),
    held: {
      row: WitnessUnread.make({
        parsedBy,
        evidence: [segment.sha256],
        harness: segment.source.harness,
        file: segment.file,
        reason
      })
    }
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
  }): ParsedLine => {
    const raw = Result.try(() => decoder.decode(buffer.subarray(start, end)))
    if (Result.isFailure(raw)) return unread(`line ${lineNumber}: invalid UTF-8`)
    const record = UnknownValue.FromJson.decodeUnknownOption(raw.success)
    const bytes = O.some({ from: start, length: end - start })
    const named = { segment, bytes, record, name: O.flatMap(record, readName) }
    const line = O.flatMap(record, readTranscriptLine)
    if (O.isSome(line)) return { ...named, held: { line: line.value } }
    return record.pipe(
      O.flatMap(readProgress),
      O.match({
        onNone: () => ({
          ...named,
          held: unread(`line ${lineNumber}: invalid or unsupported Claude Code record`).held
        }),
        onSome: (progress) => ({ ...named, held: progress.data.cached === true ? { nothing: true } : { progress } })
      })
    )
  }
  return Iterable.unfold({ start: 0, lineNumber: 1 }, ({ start, lineNumber }) => {
    if (lineNumber > 1 && start >= buffer.length) return O.none()
    let end = start
    while (end < buffer.length && buffer[end] !== 10) end += 1
    return O.some([read({ start, end, lineNumber }), { start: end + 1, lineNumber: lineNumber + 1 }])
  })
}

/**
 * The lines of one transcript, in the order of its parts, each read only when it is asked for.
 *
 * @see {@link readTranscript} for the lines together
 * @category converting
 */
export const linesIn = (parts: ReadonlyArray<TranscriptPart>): Iterable<ParsedLine> => Iterable.flatMap(parts, readPart)

/** Take from a line what is kept of it. */
const keptOf = ({ record, ...line }: ParsedLine): ReadLine => {
  const spoken = O.flatMap(record, (value) => spokenIn({ record: value, file: line.segment.file }))
  return { ...line, spoken, isUnread: O.isNone(spoken) && !O.exists(record, P.not(SignLine.isJudged)) }
}

/**
 * Read the lines of one transcript, in the order of its parts, and keep of each what the tables need.
 *
 * @category converting
 */
export const readTranscript = (parts: ReadonlyArray<TranscriptPart>): ReadonlyArray<ReadLine> =>
  pipe(linesIn(parts), Iterable.map(keptOf), A.fromIterable)

const isOwnLine = ({ isOwn }: Entry): boolean => isOwn

/**
 * The answer that a line is part of, where the line says that it cost anything.
 *
 * @category getters
 */
export const costIn = ({ held }: Pick<ReadLine, "held">): O.Option<string> => {
  if (!("line" in held) || !isAssistant(held.line)) return O.none()
  const { message } = held.line
  return readUsage(message?.usage).pipe(
    O.filter((usage) =>
      A.some(
        [usage.input_tokens, usage.output_tokens, usage.cache_read_input_tokens, usage.cache_creation_input_tokens],
        Num.isGreaterThan(0)
      )
    ),
    O.flatMap(() => O.fromUndefinedOr(message?.id))
  )
}

/**
 * The tool uses whose result stands in a line.
 *
 * @category getters
 */
export const resultsIn = ({ held }: Pick<ReadLine, "held">): ReadonlyArray<string> =>
  "line" in held
    ? A.flatMap(blocks(held.line), ({ type, tool_use_id }) =>
        type === "tool_result" && tool_use_id !== undefined ? [tool_use_id] : []
      )
    : []

const spawnTools: ReadonlyArray<string> = ["Agent", "Task", "Workflow"]
const isSpawn = (name: string | undefined) => name !== undefined && A.contains(spawnTools, name)
const messageIdWithUsage = ({ line, isPaid }: Entry) =>
  isPaid && isAssistant(line) && O.isSome(readUsage(line.message?.usage)) ? line.message?.id : undefined

const indexCalls = (entries: ReadonlyArray<Entry>) =>
  A.reduce(
    entries,
    {
      results: HashMap.empty<string, Entry & { readonly failed: boolean | undefined }>(),
      modelCalls: HashMap.empty<string, number>()
    },
    (index, entry) => {
      const id = messageIdWithUsage(entry)
      return A.reduce(
        blocks(entry.line),
        id === undefined ? index : { ...index, modelCalls: HashMap.set(index.modelCalls, id, entry.turn) },
        (current, block) =>
          block.type === "tool_result" && block.tool_use_id !== undefined
            ? {
                ...current,
                results: HashMap.set(current.results, block.tool_use_id, { ...entry, failed: block.is_error })
              }
            : current
      )
    }
  )

const briefingsRead = (input: {
  readonly entries: ReadonlyArray<Entry>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly complete: boolean
}) => {
  const calls = A.flatMap(input.entries, (entry: Entry) =>
    entry.isOwn && isAssistant(entry.line)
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
  const session = SessionKey.make({ harness: "ClaudeCode", sessionId: keyOf(A.headNonEmpty(entries)) })
  // What a copied line records is another session's. A file of copies alone has nothing else to say.
  const written = A.filter(entries, ({ isWrittenHere }) => isWrittenHere)
  const own = A.isArrayNonEmpty(written) ? written : entries
  const startedAt = A.reduce(own, A.headNonEmpty(own).line.timestamp, (earliest, { line }) =>
    DateTime.min(earliest, line.timestamp)
  )
  const recorded = <T>(pick: (line: Line) => T | undefined) =>
    A.findFirst(own, ({ line }) => O.fromUndefinedOr(pick(line)))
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
  // The result names the agent itself, whose id can differ from the tool use's.
  const child = O.flatMapNullishOr(result, (found) => found.line.toolUseResult)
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

/**
 * The tool uses of a line that count here. One in a line that does not count here still does where no source holds its
 * result, and the result counts here.
 */
const usesIn = ({
  entry,
  results,
  answered
}: {
  readonly entry: Entry
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly answered: Copies["answered"]
}) =>
  A.filter(
    blocks(entry.line),
    ({ type, id }) =>
      type === "tool_use" &&
      (entry.isOwn ||
        O.exists(
          O.fromUndefinedOr(id),
          (use) => !HashSet.has(answered, use) && results.pipe(HashMap.get(use), O.exists(isOwnLine))
        ))
  )

/** Every line of a file that a row can come from. Nothing of an erased session is among them. */
const entriesIn = ({
  lines,
  copies
}: {
  readonly lines: ReadonlyArray<ReadLine>
  readonly copies: Copies
}): ReadonlyArray<Entry> => {
  const dated = A.flatMap(lines, ({ held, segment }, place) =>
    "line" in held ? [{ line: held.line, segment, place }] : []
  )
  return A.flatMap(dated, ({ line, segment, place }, turn): ReadonlyArray<Entry> => {
    const isPaid = HashSet.has(copies.paid, place)
    return O.match(HashMap.get(copies.fates, place), {
      onNone: () => [{ line, segment, turn, isWrittenHere: true, isOwn: true, isPaid: true }],
      onSome: CopyFate.$match({
        Kept: () => [{ line, segment, turn, isWrittenHere: false, isOwn: true, isPaid }],
        Repeated: () => [{ line, segment, turn, isWrittenHere: false, isOwn: false, isPaid }],
        OfErased: () => []
      })
    })
  })
}

const toolRows = ({
  entry,
  uses,
  base,
  results,
  children,
  unread
}: {
  readonly entry: Entry
  readonly uses: ReturnType<typeof usesIn>
  readonly base: Event
  readonly children: Readonly<R.ReadonlyRecord.GroupByResult<string, A.NonEmptyReadonlyArray<Progress>>>
  readonly results: ReturnType<typeof indexCalls>["results"]
  readonly unread: (reason: string) => WitnessUnread
}): ReadonlyArray<WitnessRow> =>
  A.flatMap(uses, (block): ReadonlyArray<WitnessRow> => {
    const { name, id } = block
    if (id === undefined || name === undefined) return [unread(`turn ${base.turn}: tool use lacks name or ID`)]
    const result = HashMap.get(results, id)
    const evidence = O.match(result, {
      onNone: () => base.evidence,
      onSome: (found) => [entry.segment.sha256, found.segment.sha256] as const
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
  })

/**
 * The rows of one transcript whose lines were read in capture offset order, with tool results found by the harness's
 * call ID.
 *
 * **Details**
 *
 * A line that is left out gives no row, but keeps its number, so a turn is found under the same one as before. A file
 * that holds nothing but lines of an erased session has no session row, since all it could say is that session's.
 *
 * @category converting
 */
export const witnessRows = ({
  parts,
  lines,
  copies
}: {
  readonly parts: A.NonEmptyReadonlyArray<TranscriptPart>
  readonly lines: ReadonlyArray<ReadLine>
  /** What the copied ones among `lines` come to, by their places there. */
  readonly copies: Copies
}): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const withFate = (place: number) => HashMap.get(copies.fates, place)
  const known = A.filter(lines, (_, place) => !O.exists(withFate(place), CopyFate.$is("OfErased")))
  const own = A.filter(lines, (_, place) => !O.exists(withFate(place), P.not(CopyFate.$is("Kept"))))
  const unreadParts = A.flatMap(own, ({ held }) => ("row" in held ? [held.row] : []))
  const entries = entriesIn({ lines, copies })
  const updatesIn = A.flatMap(({ held, segment }: ReadLine): ReadonlyArray<Progress> =>
    "progress" in held ? [{ line: held.progress, segment }] : []
  )
  const { results, modelCalls } = indexCalls(entries)
  const counted = A.map(entries, (entry) => ({
    entry,
    uses: usesIn({ entry, results, answered: copies.answered })
  }))
  const calls = HashSet.fromIterable(
    A.flatMap(counted, ({ uses }) => A.flatMap(uses, ({ id, name }) => (id !== undefined && isSpawn(name) ? [id] : [])))
  )
  const orphanRows = A.map(
    A.filter(updatesIn(own), (entry) => !HashSet.has(calls, entry.line.parentToolUseID)),
    (update) =>
      WitnessUnread.make({
        file: update.segment.file,
        harness: update.segment.source.harness,
        parsedBy,
        evidence: [update.segment.sha256],
        reason: "child progress has no matching parent tool call"
      })
  )
  const children = A.groupBy(updatesIn(known), (update) => update.line.parentToolUseID)
  if (!A.isReadonlyArrayNonEmpty(entries))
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
  const turns = A.flatMap(counted, ({ entry, uses }): ReadonlyArray<WitnessRow> => {
    const { line, segment, turn } = entry
    const base = { session, turn, parsedBy, evidence: [segment.sha256] as const, at: line.timestamp }
    const unread = (reason: string) =>
      WitnessUnread.make({ ...base, harness: session.harness, file: segment.file, reason })
    const tools = toolRows({ entry, uses, base, results, children, unread })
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
    const itself = entry.isOwn ? [WitnessTurn.make({ ...base, role: roleOf(line) }), ...compaction] : []
    return [...itself, ...(entry.isPaid ? model() : []), ...tools]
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

/**
 * Parse one transcript by itself, with every line in it taken as its own.
 *
 * @category converting
 */
export const parseTranscript = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows =>
  witnessRows({ parts, lines: readTranscript(parts), copies: noCopies })
