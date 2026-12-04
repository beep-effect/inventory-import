/**
 * Rebuild Grok Build session identity from the native summary, checking captured conversation files for unread data.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { KnownText, UnknownSetting } from "@beep/agent-record-model/Common"
import { ParserVersion, RunSettings, SessionKey, WitnessSession, WitnessUnread } from "@beep/agent-record-model/Witness"

import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"
import { GrokSummary } from "./GrokCapture.schema.ts"

/**
 * The parser version stamped on Grok Witness rows.
 *
 * @category constructors
 */
export const grokParserVersion = ParserVersion.make("grok@1")

const unknown = UnknownSetting.make({})
const readSummary = S.decodeUnknownOption(GrokSummary)
const validJson = S.decodeUnknownResult(S.fromJsonString(S.Unknown))
const textOf = (part: TranscriptPart) =>
  O.flatMap(part.bytes, (bytes) =>
    O.getSuccess(Result.try(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)))
  )

const supportingJsonProblem = ({ file, text }: { readonly file: string; readonly text: string }): O.Option<string> => {
  if (Str.endsWith(".jsonl")(file)) {
    const invalid = A.filter(
      Str.split(text, "\n"),
      (line) => Str.isNonEmpty(Str.trim(line)) && Result.isFailure(validJson(line))
    ).length
    return invalid > 0 ? O.some(`${invalid} Grok records could not be decoded as JSON`) : O.none()
  }
  return Str.endsWith(".json")(file) && Result.isFailure(validJson(text))
    ? O.some("invalid Grok JSON document")
    : O.none()
}

/**
 * Read the native session identifier from a Grok evidence path.
 *
 * @category converting
 */
export const grokSessionOf = (file: string): string => A.headNonEmpty(Str.split(file, "/"))

/**
 * Read a Grok session from its captured summary and supporting evidence.
 *
 * @category getters
 */
export const parseGrok = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const id = grokSessionOf(first.file)
  const summaryFile = `${id}/summary.json`
  const unread = MutableList.make<WitnessUnread>()
  const summaries = MutableList.make<{ readonly metadata: GrokSummary; readonly part: TranscriptPart }>()
  const addUnread = (part: TranscriptPart) => (reason: string) =>
    MutableList.append(
      unread,
      WitnessUnread.make({
        parsedBy: grokParserVersion,
        harness: "Grok",
        file: part.segment.file,
        evidence: [part.segment.sha256],
        reason
      })
    )
  for (const part of parts) {
    const file = part.segment.file
    const text = textOf(part)
    if (O.isNone(text)) {
      addUnread(part)("missing or unreadable Grok evidence, or invalid UTF-8")
      continue
    }
    if (file === summaryFile) {
      const metadata = O.filter(readSummary(text.value), (summary) => summary.info.id === id)
      if (O.isNone(metadata)) addUnread(part)("invalid Grok session summary")
      else MutableList.append(summaries, { metadata: metadata.value, part })
      continue
    }
    const problem = supportingJsonProblem({ file, text: text.value })
    if (O.isSome(problem)) addUnread(part)(problem.value)
  }
  const latest = A.reduce(
    MutableList.takeAll(summaries),
    O.none<{ readonly metadata: GrokSummary; readonly part: TranscriptPart }>(),
    (selected, entry) =>
      O.isNone(selected) ||
      DateTime.isGreaterThan(entry.part.segment.capturedAt, selected.value.part.segment.capturedAt)
        ? O.some(entry)
        : selected
  )
  if (O.isNone(latest)) {
    const failures = MutableList.takeAll(unread)
    if (A.isReadonlyArrayNonEmpty(failures)) return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: failures }
    addUnread(A.headNonEmpty(parts))("no Grok session summary was captured")
    return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: MutableList.takeAll(unread) }
  }
  const { metadata } = latest.value
  const row = WitnessSession.make({
    session: SessionKey.make({ harness: "Grok", sessionId: id }),
    writer: first.writer,
    repository: first.source.repository,
    root: first.source.root,
    file: summaryFile,
    startedAt: metadata.created_at,
    worktree: KnownText.make({ value: metadata.info.cwd }),
    branch: unknown,
    evidence: A.map(parts, (part) => part.segment.sha256),
    parsedBy: grokParserVersion,
    settings: RunSettings.make({
      modelAsked: O.match(metadata.current_model_id, {
        onNone: () => unknown,
        onSome: (value) => KnownText.make({ value })
      }),
      modelAnswered: unknown,
      effort: unknown,
      ultracode: unknown,
      fastMode: unknown,
      harnessVersion: unknown,
      route: unknown
    })
  })
  return { day: DateTime.formatIsoDateUtc(row.startedAt), rows: [row, ...MutableList.takeAll(unread)] }
}
