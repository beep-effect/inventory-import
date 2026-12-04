/**
 * Facts kept in an import audit line and the two columns a reader sees in Activity.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { SourceHash } from "@beep/locale/Entry"
import { LocaleTag } from "@beep/locale/LocaleTag"
import type { WordsShape } from "@beep/locale/Words"

import { Role } from "./Role.schema.ts"
import { $I } from "./internal/identity.ts"

/** The assignment or removal of a file column in a recorded match. */
export const MatchPart = S.TaggedUnion({
  Assigned: { key: S.String, field: S.String, letter: S.String, heading: S.String, fileName: S.String },
  Cleared: { key: S.String, field: S.String, fileName: S.String }
}).pipe($I.annotate("MatchPart", { description: "A column assigned or cleared by a match in an import" }))
/** The number of earlier decisions a column match reversed, grouped by decision kind. */
export const MatchCount = S.TaggedUnion({
  Accept: { count: S.Natural },
  Stored: { count: S.Natural },
  Twin: { count: S.Natural },
  Undo: { count: S.Natural }
}).pipe($I.annotate("MatchCount", { description: "Decisions taken back by a match, counted by kind" }))
/** Messages identifying the field and file column that a match changed. */
export const matchParts = {
  cases: MatchPart,
  en: {
    Assigned: '{$field} reads column {$letter} "{$heading}" in {$fileName}',
    Cleared: "{$field}: no column, in {$fileName}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof MatchPart>
/** Plural messages for decisions reversed by a column match. */
export const matchCounts = {
  cases: MatchCount,
  en: {
    Accept:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 accepted proposal}}\n* {{{$count} accepted proposals}}",
    Stored:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 Replace or Keep-stored}}\n* {{{$count} Replaces or Keep-storeds}}",
    Twin: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 keep of one of two}}\n* {{{$count} keeps of one of two}}",
    Undo: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 undone fix}}\n* {{{$count} undone fixes}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof MatchCount>

/** Facts stored with an audit event so each reader can see its details in their own language. */
export const ActivityFact = S.TaggedUnion({
  Matched: { parts: S.Array(MatchPart), takeBacks: S.Array(MatchCount) },
  MatchedWithTakeBacks: { parts: S.Array(MatchPart), takeBacks: S.Array(MatchCount) },
  Downloaded: {
    fileName: S.String,
    importId: S.String,
    revision: S.Natural,
    locale: LocaleTag,
    catalogHash: SourceHash,
    csvHash: SourceHash,
    rows: S.Natural
  },
  AskedForView: { table: S.String, count: S.Natural, model: S.String },
  SuggestionsByModel: { fileName: S.String, count: S.Natural, model: S.String },
  SuggestionsByRules: { fileName: S.String, count: S.Natural },
  PersonAdded: { name: S.String, role: Role },
  PersonRemoved: { name: S.String, role: Role },
  RoleChanged: { name: S.String, from: Role, to: Role },
  ConfirmFailed: { fileName: S.String },
  TakeBackFailed: { fileName: S.String },
  Uploaded: { fileName: S.String, rows: S.Natural },
  RemovedOpen: { fileName: S.String, rows: S.Natural },
  RemovedAfterTakeBack: { fileName: S.String, rows: S.Natural },
  ReopenedAfterTakeBack: { fileName: S.String },
  ReopenedForRows: { fileName: S.String },
  ItemEdited: { sku: S.String, name: S.String },
  Imported: { fileName: S.String, created: S.Natural, updated: S.Natural },
  TookBack: { fileName: S.String, removed: S.Natural, restored: S.Natural, kept: S.Natural }
}).pipe($I.annotate("ActivityFact", { description: "The recorded details of an action shown in Activity" }))
export type MatchPart = typeof MatchPart.Type
export declare namespace MatchPart {
  /** The file and field information carried by a recorded column assignment or removal. */
  export type Encoded =
    | {
        readonly _tag: "Assigned"
        readonly key: string
        readonly field: string
        readonly letter: string
        readonly heading: string
        readonly fileName: string
      }
    | { readonly _tag: "Cleared"; readonly key: string; readonly field: string; readonly fileName: string }
}
export type MatchCount = typeof MatchCount.Type
export declare namespace MatchCount {
  /** The decision kind and count written when a match reverses earlier decisions. */
  export type Encoded =
    | { readonly _tag: "Accept"; readonly count: number }
    | { readonly _tag: "Stored"; readonly count: number }
    | { readonly _tag: "Twin"; readonly count: number }
    | { readonly _tag: "Undo"; readonly count: number }
}
export type ActivityFact = typeof ActivityFact.Type
export declare namespace ActivityFact {
  /** The tagged audit event and its recorded parameters before decoding. */
  export type Encoded =
    | {
        readonly _tag: "Matched"
        readonly parts: ReadonlyArray<MatchPart.Encoded>
        readonly takeBacks: ReadonlyArray<MatchCount.Encoded>
      }
    | {
        readonly _tag: "MatchedWithTakeBacks"
        readonly parts: ReadonlyArray<MatchPart.Encoded>
        readonly takeBacks: ReadonlyArray<MatchCount.Encoded>
      }
    | {
        readonly _tag: "Downloaded"
        readonly fileName: string
        readonly importId: string
        readonly revision: number
        readonly locale: LocaleTag.Encoded
        readonly catalogHash: SourceHash.Encoded
        readonly csvHash: SourceHash.Encoded
        readonly rows: number
      }
    | { readonly _tag: "AskedForView"; readonly table: string; readonly count: number; readonly model: string }
    | { readonly _tag: "SuggestionsByModel"; readonly fileName: string; readonly count: number; readonly model: string }
    | { readonly _tag: "SuggestionsByRules"; readonly fileName: string; readonly count: number }
    | { readonly _tag: "PersonAdded"; readonly name: string; readonly role: Role.Encoded }
    | { readonly _tag: "PersonRemoved"; readonly name: string; readonly role: Role.Encoded }
    | { readonly _tag: "RoleChanged"; readonly name: string; readonly from: Role.Encoded; readonly to: Role.Encoded }
    | { readonly _tag: "Uploaded"; readonly fileName: string; readonly rows: number }
    | { readonly _tag: "RemovedOpen"; readonly fileName: string; readonly rows: number }
    | { readonly _tag: "RemovedAfterTakeBack"; readonly fileName: string; readonly rows: number }
    | { readonly _tag: "ReopenedAfterTakeBack"; readonly fileName: string }
    | { readonly _tag: "ReopenedForRows"; readonly fileName: string }
    | { readonly _tag: "ConfirmFailed"; readonly fileName: string }
    | { readonly _tag: "TakeBackFailed"; readonly fileName: string }
    | { readonly _tag: "ItemEdited"; readonly sku: string; readonly name: string }
    | { readonly _tag: "Imported"; readonly fileName: string; readonly created: number; readonly updated: number }
    | {
        readonly _tag: "TookBack"
        readonly fileName: string
        readonly removed: number
        readonly restored: number
        readonly kept: number
      }
}

const Count = S.TaggedUnion({
  Replaced: { count: S.Natural },
  Removed: { count: S.Natural },
  Restored: { count: S.Natural },
  Kept: { count: S.Natural }
}).pipe($I.annotate("Count", { description: "The number of items affected by one part of an import or take-back" }))
/** Plural phrases for items replaced, removed, restored or kept. */
export const counts = {
  cases: Count,
  en: {
    Replaced: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{ and replaced {$count}}}",
    Removed: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 item}}\n* {{{$count} items}}",
    Restored:
      ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n1 {{, restored 1 item it had replaced}}\n* {{, restored {$count} items it had replaced}}",
    Kept: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{, kept {$count} that had changed since}}"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof Count>

/** Action codes exposed by the Activity API across reader languages. */
export const activityActionCode = ActivityFact.match({
  Matched: () => "MatchedAColumn",
  MatchedWithTakeBacks: () => "MatchedAColumn",
  Downloaded: () => "DownloadedRowsNotImported",
  AskedForView: () => "AskedForAView",
  SuggestionsByModel: () => "AskedForSuggestions",
  SuggestionsByRules: () => "AskedForSuggestions",
  PersonAdded: () => "AddedPerson",
  PersonRemoved: () => "RemovedPerson",
  RoleChanged: () => "ChangedRole",
  ConfirmFailed: () => "ImportFailed",
  TakeBackFailed: () => "TakeBackFailed",
  Uploaded: () => "UploadedAFile",
  RemovedOpen: () => "RemovedAnImport",
  RemovedAfterTakeBack: () => "RemovedAnImport",
  ReopenedAfterTakeBack: () => "ReopenedAnImport",
  ReopenedForRows: () => "ReopenedAnImport",
  ItemEdited: () => "EditedAnItem",
  Imported: () => "ImportedItems",
  TookBack: () => "TookBackAnImport"
})

/** Short labels for the action column of the audit trail. */
export const actions = {
  cases: ActivityFact,
  en: {
    Matched: "Matched a column",
    MatchedWithTakeBacks: "Matched a column",
    Downloaded: "Downloaded rows not imported",
    AskedForView: "Asked for a view",
    SuggestionsByModel: "Asked for suggestions",
    SuggestionsByRules: "Asked for suggestions",
    PersonAdded: "Added a person",
    PersonRemoved: "Removed a person",
    RoleChanged: "Changed a role",
    ConfirmFailed: "Import failed, nothing was written",
    TakeBackFailed: "Take-back failed, nothing was changed",
    Uploaded: "Uploaded a file",
    RemovedOpen: "Removed an import",
    RemovedAfterTakeBack: "Removed an import",
    ReopenedAfterTakeBack: "Reopened an import",
    ReopenedForRows: "Reopened an import",
    ItemEdited: "Edited an item",
    Imported: "Imported items",
    TookBack: "Took back an import"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof ActivityFact>

/** Messages describing the recorded facts behind an audit action. */
export const details = {
  cases: ActivityFact,
  en: {
    Matched: "{$parts}",
    MatchedWithTakeBacks: "{$parts}; took back {$takeBacks}",
    Downloaded:
      ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 row}}\n* {{{$fileName}: {$rows} rows}}",
    AskedForView:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$table}: 1 change to the view, answered by {$model}}}\n* {{{$table}: {$count} changes to the view, answered by {$model}}}",
    SuggestionsByModel:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$fileName}: 1 suggestion for the review, answered by {$model}; nothing was changed}}\n* {{{$fileName}: {$count} suggestions for the review, answered by {$model}; nothing was changed}}",
    SuggestionsByRules:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$fileName}: 1 suggestion for the review, answered by the rules, with no model; nothing was changed}}\n* {{{$fileName}: {$count} suggestions for the review, answered by the rules, with no model; nothing was changed}}",
    PersonAdded: "{$name} as {$role}",
    PersonRemoved: "{$name} ({$role})",
    RoleChanged: "{$name}: {$from} to {$to}",
    ConfirmFailed: "{$fileName}",
    TakeBackFailed: "{$fileName}",
    Uploaded: ".input {$rows :integer useGrouping=never}\n{{{$fileName}: {$rows} rows staged, nothing imported yet}}",
    RemovedOpen:
      ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 row, nothing had been imported}}\n* {{{$fileName}: {$rows} rows, nothing had been imported}}",
    RemovedAfterTakeBack:
      ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 row, every item it created had been taken back}}\n* {{{$fileName}: {$rows} rows, every item it created had been taken back}}",
    ReopenedAfterTakeBack: "{$fileName}: to review again after it was taken back",
    ReopenedForRows: "{$fileName}: to fix the rows that were not imported",
    ItemEdited: "{$sku} {$name}",
    Imported: ".input {$created :integer useGrouping=never}\n{{Created {$created} items{$updated} from {$fileName}}}",
    TookBack: "{$fileName}: removed {$removed}{$restored}{$kept}"
  },
  es: {},
  "es-MX": {},
  parameters: {
    parts: ({ value, say }) =>
      A.join(
        A.map(value, (part) => say(part, matchParts)),
        "; "
      ),
    takeBacks: ({ value, say }) =>
      A.join(
        A.map(value, (part) => say(part, matchCounts)),
        ", "
      ),
    updated: ({ value, say }) => say(Count.cases.Replaced.make({ count: value }), counts),
    removed: ({ value, say }) => say(Count.cases.Removed.make({ count: value }), counts),
    restored: ({ value, say }) => say(Count.cases.Restored.make({ count: value }), counts),
    kept: ({ value, say }) => say(Count.cases.Kept.make({ count: value }), counts)
  }
} satisfies Book<typeof ActivityFact>

/** The audit catalogs included in the edition recorded with an import. */
export const activityBooks = { actions, details, counts, matchParts, matchCounts }
/** Render the action label and detail of one audit event for the reader. */
export const sayActivity = (words: WordsShape) => (fact: ActivityFact) => ({
  action: words.say(fact, actions),
  detail: words.say(fact, details)
})
