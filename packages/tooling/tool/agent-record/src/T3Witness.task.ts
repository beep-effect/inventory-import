/**
 * Rebuild T3 Code session rows from captured SQLite event pages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { KnownText, UnknownSetting } from "@beep/agent-record-model/Common"
import { Cursor } from "@beep/agent-record-model/Evidence"
import { ParserVersion, RunSettings, SessionKey, WitnessSession, WitnessUnread } from "@beep/agent-record-model/Witness"

import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"
import { T3Page, t3ThreadFile, t3ThreadOf } from "./T3Capture.schema.ts"

/**
 * The parser version for captured T3 Code evidence.
 *
 * @category constructors
 */
export const t3ParserVersion = ParserVersion.make("t3-code@1")

const unknown = UnknownSetting.make({})
const recorded = (value: O.Option<string>) =>
  O.match(value, { onNone: () => unknown, onSome: (value) => KnownText.make({ value }) })
const decodePage = S.decodeUnknownOption(T3Page)

const readPage = (part: TranscriptPart) =>
  O.flatMap(part.bytes, (bytes) =>
    O.flatMap(O.getSuccess(Result.try(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes))), decodePage)
  )

/**
 * Read session identity and git context from captured T3 Code evidence.
 *
 * @category getters
 */
export const parseT3 = (parts: A.NonEmptyReadonlyArray<TranscriptPart>): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const unread = MutableList.make<WitnessUnread>()
  const pages = A.getSomes(
    A.map(parts, (part) => {
      const page = O.filter(
        readPage(part),
        (value) =>
          t3ThreadOf(part.segment.file) === value.thread.thread_id &&
          A.every(value.events, (event) => (event.thread_id ?? event.stream_id) === value.thread.thread_id)
      )
      if (O.isNone(page)) {
        MutableList.append(
          unread,
          WitnessUnread.make({
            harness: "T3Code",
            parsedBy: t3ParserVersion,
            file: part.segment.file,
            evidence: [part.segment.sha256],
            reason: O.isNone(part.bytes)
              ? "segment missing, unreadable or inconsistent with its digest"
              : "invalid T3 Code event page"
          })
        )
      }
      return O.map(page, (value) => ({ thread: value.thread, segment: part.segment }))
    })
  )
  const failures = MutableList.takeAll(unread)
  if (!A.isReadonlyArrayNonEmpty(pages)) return { day: DateTime.formatIsoDateUtc(first.capturedAt), rows: failures }
  const initial = A.headNonEmpty(pages)
  const latest = A.reduce(pages, initial, (selected, page) =>
    Cursor.guards.Whole(page.segment.cursor) &&
    (!Cursor.guards.Whole(selected.segment.cursor) ||
      DateTime.isGreaterThan(page.segment.capturedAt, selected.segment.capturedAt))
      ? page
      : selected
  )
  const { thread } = latest
  const row = WitnessSession.make({
    session: SessionKey.make({ harness: "T3Code", sessionId: thread.thread_id }),
    writer: first.writer,
    repository: first.source.repository,
    root: first.source.root,
    file: t3ThreadFile(thread.thread_id),
    startedAt: thread.created_at,
    worktree: recorded(thread.worktree_path),
    branch: recorded(thread.branch),
    evidence: A.map(pages, (page) => page.segment.sha256),
    parsedBy: t3ParserVersion,
    settings: RunSettings.make({
      modelAsked: unknown,
      modelAnswered: unknown,
      effort: unknown,
      ultracode: unknown,
      fastMode: unknown,
      harnessVersion: unknown,
      route: unknown
    })
  })
  return { day: DateTime.formatIsoDateUtc(thread.created_at), rows: [row, ...failures] }
}
