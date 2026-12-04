/**
 * Rebuild Codex session rows from the captured state and history stores.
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
import { CodexPage, codexThreadOf } from "./CodexCapture.schema.ts"
import { latestSessionPage } from "./WitnessPages.task.ts"

/**
 * The parser version stamped on Codex Witness rows.
 *
 * @category constructors
 */
export const codexParserVersion = ParserVersion.make("codex@1")

const unknown = UnknownSetting.make({})
const recorded = (value: O.Option<string>) =>
  O.match(O.filter(value, Str.isNonEmpty), { onNone: () => unknown, onSome: (value) => KnownText.make({ value }) })

const readText = (part: TranscriptPart) =>
  O.flatMap(part.bytes, (bytes) =>
    O.getSuccess(Result.try(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)))
  )
const readPage = S.decodeUnknownOption(CodexPage)
const rolloutLine = S.decodeUnknownResult(S.fromJsonString(S.Unknown))
const countInvalid = (text: string): number =>
  A.filter(Str.split(text, "\n"), (line) => Str.isNonEmpty(Str.trim(line)) && Result.isFailure(rolloutLine(line)))
    .length

/**
 * Read a Codex session from its captured state, history and rollout evidence.
 *
 * @category getters
 */
export const parseCodex = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const unread = MutableList.make<WitnessUnread>()
  const raw = MutableList.make<TranscriptPart>()
  const addUnread = (part: TranscriptPart) => (reason: string) =>
    MutableList.append(
      unread,
      WitnessUnread.make({
        harness: "Codex",
        parsedBy: codexParserVersion,
        file: part.segment.file,
        evidence: [part.segment.sha256],
        reason
      })
    )
  const pages = A.getSomes(
    A.map(parts, (part) => {
      const text = readText(part)
      if (Str.endsWith(".codex-rollout.jsonl")(part.segment.file)) {
        if (O.isNone(text)) addUnread(part)("missing or unreadable Codex rollout, or invalid UTF-8")
        else {
          MutableList.append(raw, part)
          const bad = countInvalid(text.value)
          if (bad > 0) addUnread(part)(`${bad} Codex rollout records could not be decoded as JSON`)
        }
        return O.none()
      }
      const page = O.filter(
        O.flatMap(text, readPage),
        (value) =>
          codexThreadOf(part.segment.file) === value.thread.id &&
          A.every(value.rows, (row) => (row.thread_id ?? row.id ?? row.parent_thread_id) === value.thread.id)
      )
      if (O.isNone(page))
        addUnread(part)(
          O.isNone(text) ? "segment missing, unreadable or inconsistent with its digest" : "invalid Codex history page"
        )
      return O.map(page, ({ thread }) => ({ thread, segment: part.segment }))
    })
  )
  const failures = MutableList.takeAll(unread)
  if (!A.isReadonlyArrayNonEmpty(pages)) return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: failures }
  const { thread } = latestSessionPage(pages)
  const row = WitnessSession.make({
    session: SessionKey.make({ harness: "Codex", sessionId: thread.id }),
    writer: first.writer,
    repository: first.source.repository,
    root: first.source.root,
    file: `${thread.id}.codex-state.json`,
    startedAt: thread.created_at_ms,
    worktree: KnownText.make({ value: thread.cwd }),
    branch: recorded(thread.git_branch),
    evidence: [
      ...A.map(pages, (page) => page.segment.sha256),
      ...A.map(MutableList.takeAll(raw), (part) => part.segment.sha256)
    ],
    parsedBy: codexParserVersion,
    settings: RunSettings.make({
      modelAsked: recorded(thread.model),
      modelAnswered: unknown,
      effort: recorded(thread.reasoning_effort),
      ultracode: unknown,
      fastMode: unknown,
      harnessVersion: recorded(O.some(thread.cli_version)),
      route: unknown
    })
  })
  return { day: DateTime.formatIsoDateUtc(thread.created_at_ms), rows: [row, ...failures] }
}
