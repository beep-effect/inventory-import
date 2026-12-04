/**
 * Select session metadata from captured database pages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import type { Sha256 } from "@beep/agent-record-model/Common"
import { Cursor, type Segment } from "@beep/agent-record-model/Evidence"
import type { WitnessSession, WitnessUnread } from "@beep/agent-record-model/Witness"

import type { DatedRows } from "./ClaudeWitness.task.ts"

const latestSessionPage = <Page extends { readonly segment: Segment }>(pages: A.NonEmptyReadonlyArray<Page>): Page =>
  A.reduce(pages, A.headNonEmpty(pages), (selected, page) =>
    Cursor.guards.Whole(page.segment.cursor) &&
    (!Cursor.guards.Whole(selected.segment.cursor) ||
      DateTime.isGreaterThan(page.segment.capturedAt, selected.segment.capturedAt))
      ? page
      : selected
  )

/**
 * Rebuild one session from its preferred page, retaining unread rows and the capture day when no page is usable.
 *
 * @category getters
 */
export const rebuildSessionPages = <Thread>(
  pages: ReadonlyArray<{ readonly thread: Thread; readonly segment: Segment }>,
  first: Segment,
  unread: ReadonlyArray<WitnessUnread>,
  makeSession: (thread: Thread, evidence: A.NonEmptyReadonlyArray<Sha256>) => WitnessSession
): DatedRows =>
  A.match(pages, {
    onEmpty: () => ({ day: DateTime.formatIsoDateUtc(first.capturedAt), rows: unread }),
    onNonEmpty: (pages) => {
      const { thread } = latestSessionPage(pages)
      const row = makeSession(
        thread,
        A.map(pages, (page) => page.segment.sha256)
      )
      return { day: DateTime.formatIsoDateUtc(row.startedAt), rows: [row, ...unread] }
    }
  })
