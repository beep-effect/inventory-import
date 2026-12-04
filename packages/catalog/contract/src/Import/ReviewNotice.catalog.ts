/**
 * What Review tells the person after a refused or superseded save.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { $I } from "../internal/identity.ts"

/**
 * A notice or action shown while reviewing an import.
 *
 * @category models
 */
export const ReviewNotice = S.TaggedUnion({
  DownloadRow: {},
  DownloadReason: {},
  NotSaved: {},
  Wait: {},
  SaveAgain: {},
  Another: {},
  Nobody: {},
  HeldForYou: {},
  HeldHere: {},
  Refused: {},
  RefusedRows: { reason: S.String },
  Decided: { rows: S.String },
  SavedOtherwise: { rows: S.String },
  Accepted: { accepts: S.String },
  Decisions: { accepts: S.String },
  DecidedTitle: { count: S.Natural },
  SavedTitle: { count: S.Natural },
  AcceptTitle: { count: S.Natural },
  DecisionTitle: { count: S.Natural },
  OutlivedTitle: { count: S.Natural },
  Outlived: { count: S.Natural, named: S.String },
  Accept: { field: S.String, row: S.String },
  Stored: { field: S.String, row: S.String },
  Twin: { field: S.String, row: S.String },
  Undo: { field: S.String, row: S.String }
}).pipe($I.annotate("ReviewNotice", { description: "A notice or action shown while reviewing an import." }))

export type ReviewNotice = typeof ReviewNotice.Type
export declare namespace ReviewNotice {
  export type Encoded =
    | { readonly _tag: "DownloadRow" }
    | { readonly _tag: "DownloadReason" }
    | { readonly _tag: "NotSaved" }
    | { readonly _tag: "Wait" }
    | { readonly _tag: "SaveAgain" }
    | { readonly _tag: "Another" }
    | { readonly _tag: "Nobody" }
    | { readonly _tag: "HeldForYou" }
    | { readonly _tag: "HeldHere" }
    | { readonly _tag: "Refused" }
    | { readonly _tag: "RefusedRows"; readonly reason: string }
    | { readonly _tag: "Decided"; readonly rows: string }
    | { readonly _tag: "SavedOtherwise"; readonly rows: string }
    | { readonly _tag: "Accepted"; readonly accepts: string }
    | { readonly _tag: "Decisions"; readonly accepts: string }
    | { readonly _tag: "DecidedTitle"; readonly count: number }
    | { readonly _tag: "SavedTitle"; readonly count: number }
    | { readonly _tag: "AcceptTitle"; readonly count: number }
    | { readonly _tag: "DecisionTitle"; readonly count: number }
    | { readonly _tag: "OutlivedTitle"; readonly count: number }
    | { readonly _tag: "Outlived"; readonly count: number; readonly named: string }
    | { readonly _tag: "Accept"; readonly field: string; readonly row: string }
    | { readonly _tag: "Stored"; readonly field: string; readonly row: string }
    | { readonly _tag: "Twin"; readonly field: string; readonly row: string }
    | { readonly _tag: "Undo"; readonly field: string; readonly row: string }
}

export const reviewNotices = {
  cases: ReviewNotice,
  en: {
    DownloadRow: "Row",
    DownloadReason: "Why it was not imported",
    NotSaved: "Not saved yet",
    Wait: "Your last decision is kept in this browser, and the server did not take it. Save again sends it now; where someone decided that row meanwhile, the review asks you which stands.",
    SaveAgain: "Save again",
    Another: "Not saved: someone else is signed in",
    Nobody: "Not saved: you are signed out",
    HeldForYou:
      "Your last decision is kept in this browser for you, and was not sent as them. Sign in again as yourself in this tab, then Save again sends it.",
    HeldHere:
      "Your last decision is kept in this browser. Sign in again as yourself in this tab, then Save again sends it.",
    Refused: "Your last decision was not saved",
    RefusedRows:
      "{$reason} It is listed above the review until you decide that row again or dismiss it; the review shows what was saved.",
    Decided:
      "Someone else or another tab decided {$rows} while your decision waited, so it was not saved over theirs. The import's review asks you which stands.",
    SavedOtherwise:
      "What is saved of {$rows} is not what you last decided, so your decision was not saved over it. The import's review asks you which stands.",
    Accepted: "The column was matched again after you accepted: {$accepts}. Each row shows its proposal again.",
    Decisions:
      "A column was matched again after you decided: {$accepts}. Each row shows what it reads now, to decide again.",
    DecidedTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row was decided since}}\n* {{{$count} rows were decided since}}",
    SavedTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row was not saved}}\n* {{{$count} rows were not saved}}",
    AcceptTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{An accept was taken back}}\n* {{{$count} accepts were taken back}}",
    DecisionTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{A decision was taken back}}\n* {{{$count} decisions were taken back}}",
    OutlivedTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 decision of yours was not part of this import}}\n* {{{$count} decisions of yours were not part of this import}}",
    Outlived:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{The import was confirmed, and opened again, before it was saved, so it was not sent: {$named}. The review shows the import as it is now.}}\n* {{The import was confirmed, and opened again, before they were saved, so they were not sent: {$named}. The review shows the import as it is now.}}",
    Accept: "{$field} on {$row}",
    Stored: "the keep-or-replace on {$row} ({$field} matched again)",
    Twin: "the row kept of two on {$row} ({$field} matched again)",
    Undo: "the undone fix of {$field} on {$row}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof ReviewNotice>

/** The existing English reader of review notifications. */
export const sayNotice = English.words.say(reviewNotices)
