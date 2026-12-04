/**
 * Select session metadata from captured database pages.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import { Cursor, type Segment } from "@beep/agent-record-model/Evidence"

/**
 * Prefer the latest whole snapshot when one is present, otherwise keep the first history page.
 *
 * @category getters
 */
export const latestSessionPage = <Page extends { readonly segment: Segment }>(
  pages: A.NonEmptyReadonlyArray<Page>
): Page =>
  A.reduce(pages, A.headNonEmpty(pages), (selected, page) =>
    Cursor.guards.Whole(page.segment.cursor) &&
    (!Cursor.guards.Whole(selected.segment.cursor) ||
      DateTime.isGreaterThan(page.segment.capturedAt, selected.segment.capturedAt))
      ? page
      : selected
  )
