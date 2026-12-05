/**
 * Select session metadata from captured database pages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"

import type { Sha256 } from "@beep/agent-record-model/Common"
import type { Segment } from "@beep/agent-record-model/Evidence"
import { Cursor } from "@beep/agent-record-model/Evidence"
import type { WitnessUnread } from "@beep/agent-record-model/Witness"
import { WitnessSession } from "@beep/agent-record-model/Witness"

import type { DatedRows, TranscriptPart } from "./ClaudeWitness.task.ts"

const latestSessionPage = <Page extends { readonly segment: Segment }>(pages: A.NonEmptyReadonlyArray<Page>): Page =>
  A.reduce(pages, A.headNonEmpty(pages), (selected, page) =>
    Cursor.guards.Whole(page.segment.cursor) &&
    (!Cursor.guards.Whole(selected.segment.cursor) ||
      DateTime.isGreaterThan(page.segment.capturedAt, selected.segment.capturedAt))
      ? page
      : selected
  )

type PageSession = Pick<
  WitnessSession,
  "session" | "file" | "startedAt" | "worktree" | "branch" | "evidence" | "parsedBy" | "settings"
> &
  Partial<Pick<WitnessSession, "briefingReads">>

/**
 * Rebuild one session from its preferred page, retaining unread rows and the capture day when no page is usable.
 *
 * @category converting
 */
export const rebuildSessionPages = <Thread>({
  parts,
  unread,
  readPage,
  sessionFields
}: {
  readonly parts: A.NonEmptyReadonlyArray<TranscriptPart>
  readonly unread: MutableList.MutableList<WitnessUnread>
  readonly readPage: (part: TranscriptPart) => O.Option<{ readonly thread: Thread }>
  readonly sessionFields: (page: {
    readonly thread: Thread
    readonly evidence: A.NonEmptyReadonlyArray<Sha256>
  }) => PageSession
}): DatedRows => {
  const first = A.headNonEmpty(parts).segment
  const pages = A.getSomes(
    A.map(parts, (part) => O.map(readPage(part), ({ thread }) => ({ thread, segment: part.segment })))
  )
  const failures = MutableList.takeAll(unread)
  return A.match(pages, {
    onEmpty: () => ({ day: DateTime.formatIsoDateUtc(first.capturedAt), rows: failures }),
    onNonEmpty: (pages) => {
      const { thread } = latestSessionPage(pages)
      const evidence = A.map(pages, (page) => page.segment.sha256)
      const row = WitnessSession.make({
        ...sessionFields({ thread, evidence }),
        writer: first.writer,
        repository: first.source.repository,
        root: first.source.root
      })
      return { day: DateTime.formatIsoDateUtc(row.startedAt), rows: [row, ...failures] }
    }
  })
}
