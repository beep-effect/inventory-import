/**
 * The words of the automatic notices: an import that is complete, a result that was taken back and a new membership.
 * A notice names the organization and the counts. It never names a file, another person or a row's contents.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"

import { Role } from "./Role.schema.ts"
import { DisplayName, Instant } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A subject or paragraph of an automatic notice
 *
 * **Details**
 *
 * The day and time of a confirmation are two fields holding the same instant, since the message says each on its own.
 *
 * @see {@link NoticeText.Encoded} for the cases tagged `ImportComplete` and `ImportTakenBack` among others
 * @category models
 */
export const NoticeText = S.TaggedUnion({
  CompleteSubject: {},
  CorrectionSubject: {},
  MembershipSubject: {},
  ImportComplete: { organizationName: DisplayName },
  CompleteCounts: {
    created: S.Natural,
    updated: S.Natural,
    already: S.Natural,
    notImported: S.Natural,
    all: S.Natural
  },
  WhyNotImported: { count: S.Natural },
  ImportTakenBack: { organizationName: DisplayName, day: Instant, time: Instant },
  TakenBackCounts: { removed: S.Natural, restored: S.Natural, kept: S.Natural },
  WhyKept: { count: S.Natural },
  MemberAdded: { organizationName: DisplayName, role: Role },
  WhereToSignIn: { organizationName: DisplayName },
  Automatic: {}
}).pipe($I.annotate("NoticeText", { description: "A subject or paragraph of an automatic notice" }))
export type NoticeText = typeof NoticeText.Type
export declare namespace NoticeText {
  /**
   * The subject or paragraph with the organization, counts, role or times it names, before decoding.
   *
   * @see {@link NoticeText} for the schema that checks the cases tagged `ImportComplete` and `ImportTakenBack` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "CompleteSubject" }
    | { readonly _tag: "CorrectionSubject" }
    | { readonly _tag: "MembershipSubject" }
    | { readonly _tag: "ImportComplete"; readonly organizationName: DisplayName.Encoded }
    | {
        readonly _tag: "CompleteCounts"
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
        readonly all: number
      }
    | { readonly _tag: "WhyNotImported"; readonly count: number }
    | {
        readonly _tag: "ImportTakenBack"
        readonly organizationName: DisplayName.Encoded
        readonly day: Instant.Encoded
        readonly time: Instant.Encoded
      }
    | { readonly _tag: "TakenBackCounts"; readonly removed: number; readonly restored: number; readonly kept: number }
    | { readonly _tag: "WhyKept"; readonly count: number }
    | { readonly _tag: "MemberAdded"; readonly organizationName: DisplayName.Encoded; readonly role: Role.Encoded }
    | { readonly _tag: "WhereToSignIn"; readonly organizationName: DisplayName.Encoded }
    | { readonly _tag: "Automatic" }
}

/** Each role with its article, as a notice names what the new member was added as. */
const roleGiven = {
  cases: Role,
  en: { viewer: "a Viewer", editor: "an Editor", admin: "an Admin" },
  englishOnly: true,
  es: {},
  "es-MX": {}
} satisfies Book<typeof Role>

const utc = DateTime.zoneMakeNamedUnsafe("UTC")

/**
 * The approved subjects and paragraphs, with the singular and plural of each count.
 *
 * **Details**
 *
 * The mail is sent in English, so no Spanish is written here. Counts are written without separators and the time of a
 * confirmation is in UTC, as the message says.
 *
 * decision: 2026-12-24-words-for-import-and-membership-mail
 *
 * @category constants
 */
export const noticeTexts = {
  cases: NoticeText,
  en: {
    CompleteSubject: "Your import is complete",
    CorrectionSubject: "Correction to your import result",
    MembershipSubject: "You’ve been added to an organization in Inventory",
    ImportComplete: "Your import in {$organizationName} is complete.",
    CompleteCounts:
      "Imported {$created :integer useGrouping=never}\nUpdated {$updated :integer useGrouping=never}\nAlready there {$already :integer useGrouping=never}\nNot imported {$notImported :integer useGrouping=never}\nAll {$all :integer useGrouping=never}",
    WhyNotImported:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Open the Result step in Inventory to see why 1 row was not imported.}}\n* {{Open the Result step in Inventory to see why {$count} rows were not imported.}}",
    ImportTakenBack: "The import you confirmed in {$organizationName} on {$day} at {$time} UTC was taken back.",
    TakenBackCounts:
      "Removed {$removed :integer useGrouping=never}\nRestored {$restored :integer useGrouping=never}\nKept {$kept :integer useGrouping=never}",
    WhyKept:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Inventory kept 1 item because it changed after the import.}}\n* {{Inventory kept {$count} items because they changed after the import.}}",
    MemberAdded: "You’ve been added to {$organizationName} as {$role}.",
    WhereToSignIn:
      "Sign in to Inventory with this email address. If another organization opens, choose {$organizationName} in the sidebar.",
    Automatic: "This is an automatic message. Replies are not read."
  },
  parameters: {
    day: ({ value, formatters }) => formatters.dateIn(value, utc, "MonthAndDay"),
    time: ({ value, formatters }) => formatters.dateIn(value, utc, "HourAndMinute"),
    role: ({ value, say }) => say(value, roleGiven)
  },
  englishOnly: true,
  es: {},
  "es-MX": {}
} satisfies Book<typeof NoticeText>
