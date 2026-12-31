/**
 * Facts kept in an import audit line and the two columns a reader sees in Activity.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { SourceHash, modelEntry } from "@beep/locale/Entry"
import { LocaleTag } from "@beep/locale/LocaleTag"
import type { WordsShape } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"
import { withJsonText } from "@beep/schema/Wire"

import { Role } from "./Role.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A column assigned or cleared by a match in an import
 *
 * **Details**
 *
 * The assignment or removal of a file column in a recorded match.
 *
 * @see {@link MatchPart.Encoded} for the cases tagged `Assigned` and `Cleared`
 * @category models
 */
export const MatchPart = S.TaggedUnion({
  Assigned: { key: S.String, field: S.String, letter: S.String, heading: S.String, fileName: S.String },
  Cleared: { key: S.String, field: S.String, fileName: S.String }
}).pipe($I.annotate("MatchPart", { description: "A column assigned or cleared by a match in an import" }))
/**
 * Decisions taken back by a match, counted by kind
 *
 * **Details**
 *
 * The number of earlier decisions a column match reversed, grouped by decision kind.
 *
 * @see {@link MatchCount.Encoded} for the cases tagged `Accept` and `Stored` among others
 * @category models
 */
export const MatchCount = S.TaggedUnion({
  Accept: { count: S.Natural },
  Stored: { count: S.Natural },
  Twin: { count: S.Natural },
  Undo: { count: S.Natural }
}).pipe($I.annotate("MatchCount", { description: "Decisions taken back by a match, counted by kind" }))
/**
 * Messages identifying the field and file column that a match changed.
 *
 * @category constants
 */
export const matchParts = {
  cases: MatchPart,
  en: {
    Assigned: '{$field} reads column {$letter} "{$heading}" in {$fileName}',
    Cleared: "{$field}: no column, in {$fileName}"
  },
  es: {
    Assigned: modelEntry({
      text: '{$field} lee la columna {$letter} "{$heading}" en {$fileName}',
      sourceHash: "8b12048fab5bbb8dcf3b6aa7ec5c10359be7702944d9057398f212df598b60e3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Cleared: modelEntry({
      text: "{$field}: sin columna, en {$fileName}",
      sourceHash: "6c05bdc1aef908a8d46ab2afb60bf392677764620d1fdf7fd27e73b7a7ddf7a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof MatchPart>
/**
 * Plural messages for decisions reversed by a column match.
 *
 * @category constants
 */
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
  es: {
    Accept: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 propuesta aceptada}}\n* {{{$count} propuestas aceptadas}}",
      sourceHash: "38bef3ce2ae956a81cad8e4e2e98ed4bd9e906a0b4673e483b7ce36ca3938b27",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Stored: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 Reemplazar o Mantener almacenado}}\n* {{{$count} Reemplazos o Mantener almacenados}}",
      sourceHash: "27759228bb96f59d2fd01c0bc5ceb287527782ccd87e554a05c3766b1c5cb226",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Twin: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 conservación de una de dos}}\n* {{{$count} conservaciones de una de dos}}",
      sourceHash: "fc4de5456d33f4f7e4bff30c429b29165886cc4ac822837ff743ae2a8eddaa6c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Undo: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 corrección deshecha}}\n* {{{$count} correcciones deshechas}}",
      sourceHash: "e1ac49d5bb5f9b65c203bbf4ebc3548aa2e751f0a51005ad2b5ed849508a3887",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof MatchCount>

const downloadFields = {
  fileName: S.String,
  importId: S.String,
  change: S.OptionFromOptionalKey(S.Natural).annotateKey({
    description: "The import's last change the file was made at; left out of a line stored before downloads named it"
  }),
  revision: S.OptionFromOptionalKey(S.Natural).annotateKey({
    description: "The import's revision the file was made at: only in a line stored before imports stopped having one"
  }),
  locale: LocaleTag,
  catalogHash: SourceHash,
  csvHash: SourceHash,
  rows: S.Natural
}

/**
 * The recorded details of an action shown in Activity
 *
 * **Details**
 *
 * Facts stored with an audit event so each reader can see its details in their own language.
 *
 * @see {@link ActivityFact.Encoded} for the cases tagged `Matched` and `MatchedWithTakeBacks` among others
 * @category models
 */
export const ActivityFact = S.TaggedUnion({
  Matched: { parts: S.Array(MatchPart), takeBacks: S.Array(MatchCount) },
  MatchedWithTakeBacks: { parts: S.Array(MatchPart), takeBacks: S.Array(MatchCount) },
  Downloaded: downloadFields,
  ReviewDownload: downloadFields,
  AskedForView: { table: S.String, count: S.Natural, model: S.String },
  SuggestionsByModel: { fileName: S.String, count: S.Natural, model: S.String },
  SuggestionsByRules: { fileName: S.String, count: S.Natural },
  PersonAdded: { name: S.String, role: Role },
  PersonRemoved: { name: S.String, role: Role },
  RoleChanged: { name: S.String, from: Role, to: Role },
  TeamCreated: { team: S.String },
  TeamRenamed: { from: S.String, to: S.String },
  TeamDeleted: { team: S.String },
  TeamMemberAdded: { name: S.String, team: S.String },
  TeamMemberRemoved: { name: S.String, team: S.String },
  DefinedRoleGranted: { name: S.String, role: S.String },
  DefinedRoleRevoked: { name: S.String, role: S.String },
  ConfirmFailed: { fileName: S.String },
  TakeBackFailed: { fileName: S.String },
  Uploaded: { fileName: S.String, rows: S.Natural },
  RemovedOpen: { fileName: S.String, rows: S.Natural },
  RemovedAfterTakeBack: { fileName: S.String, rows: S.Natural },
  ReopenedAfterTakeBack: { fileName: S.String },
  ReopenedForRows: { fileName: S.String },
  ItemEdited: { sku: S.String, name: S.String },
  Imported: { fileName: S.String, created: S.Natural, updated: S.Natural },
  TookBack: { fileName: S.String, removed: S.Natural, restored: S.Natural, kept: S.Natural },
  FinishedTakeBack: { fileName: S.String, removed: S.Natural, restored: S.Natural, kept: S.Natural },
  FinishedImport: { fileName: S.String, created: S.Natural, updated: S.Natural }
}).pipe(
  $I.annotate("ActivityFact", { description: "The recorded details of an action shown in Activity" }),
  withJsonText
)
export type MatchPart = typeof MatchPart.Type
export declare namespace MatchPart {
  /**
   * The file and field information carried by a recorded column assignment or removal.
   *
   * @see {@link MatchPart} for the schema that checks the cases tagged `Assigned` and `Cleared`
   * @category models
   */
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
  /**
   * The decision kind and count written when a match reverses earlier decisions.
   *
   * @see {@link MatchCount} for the schema that checks the cases tagged `Accept` and `Stored` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Accept"; readonly count: number }
    | { readonly _tag: "Stored"; readonly count: number }
    | { readonly _tag: "Twin"; readonly count: number }
    | { readonly _tag: "Undo"; readonly count: number }
}
export type ActivityFact = typeof ActivityFact.Type
export declare namespace ActivityFact {
  /**
   * The tagged audit event and its recorded parameters before decoding.
   *
   * @see {@link ActivityFact} for the schema that checks the cases tagged `Matched` and `MatchedWithTakeBacks` among others
   * @category models
   */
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
        readonly change?: number
        readonly revision?: number
        readonly locale: LocaleTag.Encoded
        readonly catalogHash: SourceHash.Encoded
        readonly csvHash: SourceHash.Encoded
        readonly rows: number
      }
    | {
        readonly _tag: "ReviewDownload"
        readonly fileName: string
        readonly importId: string
        readonly change?: number
        readonly revision?: number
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
    | { readonly _tag: "TeamCreated"; readonly team: string }
    | { readonly _tag: "TeamRenamed"; readonly from: string; readonly to: string }
    | { readonly _tag: "TeamDeleted"; readonly team: string }
    | { readonly _tag: "TeamMemberAdded"; readonly name: string; readonly team: string }
    | { readonly _tag: "TeamMemberRemoved"; readonly name: string; readonly team: string }
    | { readonly _tag: "DefinedRoleGranted"; readonly name: string; readonly role: string }
    | { readonly _tag: "DefinedRoleRevoked"; readonly name: string; readonly role: string }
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
    | {
        readonly _tag: "FinishedTakeBack"
        readonly fileName: string
        readonly removed: number
        readonly restored: number
        readonly kept: number
      }
    | { readonly _tag: "FinishedImport"; readonly fileName: string; readonly created: number; readonly updated: number }
}

/**
 * The facts recorded for a browser-prepared or server-issued CSV
 *
 * @see {@link DownloadFact.Encoded} for the `Downloaded` and `ReviewDownload` records
 * @category models
 */
export const DownloadFact = S.Union([ActivityFact.cases.Downloaded, ActivityFact.cases.ReviewDownload]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("DownloadFact", { description: "The facts recorded for a browser-prepared or server-issued CSV" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type DownloadFact = typeof DownloadFact.Type
export declare namespace DownloadFact {
  /**
   * The two CSV receipt variants as stored.
   *
   * @see {@link DownloadFact} for how the schema distinguishes `Downloaded` from `ReviewDownload`
   * @category models
   */
  export type Encoded = Extract<ActivityFact.Encoded, { readonly _tag: "Downloaded" | "ReviewDownload" }>
}

const Count = S.TaggedUnion({
  Replaced: { count: S.Natural },
  Removed: { count: S.Natural },
  Restored: { count: S.Natural },
  Kept: { count: S.Natural }
}).pipe($I.annotate("Count", { description: "The number of items affected by one part of an import or take-back" }))
/**
 * Plural phrases for items replaced, removed, restored or kept.
 *
 * @category constants
 */
export const counts = {
  cases: Count,
  en: {
    Replaced: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{ and replaced {$count}}}",
    Removed: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 item}}\n* {{{$count} items}}",
    Restored:
      ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n1 {{, restored 1 item it had replaced}}\n* {{, restored {$count} items it had replaced}}",
    Kept: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{, kept {$count} that had changed since}}"
  },
  es: {
    Replaced: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{ y reemplazados {$count}}}",
      sourceHash: "0afbdff94f682080ab8c5dd9e45627e3f22a7bf4bd83df0033ea34cb2f947bc8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Removed: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 elemento}}\n* {{{$count} elementos}}",
      sourceHash: "c3c4b5a40b27d375af6c169f0d300e8423c05466f28fb55e7af277e455b7c302",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Restored: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n1 {{, restauró 1 elemento que había reemplazado}}\n* {{, restauró {$count} elementos que había reemplazado}}",
      sourceHash: "c3e942b5b31316a8f1ca56ceb46b588fcf79f164c46c98dd57c854ce0b76694d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Kept: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n0 {{}}\n* {{, conservó {$count} que había cambiado desde entonces}}",
      sourceHash: "0257a2ecda18b4056d1ef55530dfc0455499160167c9b566432f4f56b8ba71e1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof Count>

/**
 * Action codes exposed by the Activity API across reader languages.
 *
 * @category converting
 */
export const activityActionCode = ActivityFact.match({
  Matched: () => "MatchedAColumn",
  MatchedWithTakeBacks: () => "MatchedAColumn",
  Downloaded: () => "DownloadedRowsNotImported",
  ReviewDownload: () => "PreparedReviewCsv",
  AskedForView: () => "AskedForAView",
  SuggestionsByModel: () => "AskedForSuggestions",
  SuggestionsByRules: () => "AskedForSuggestions",
  PersonAdded: () => "AddedPerson",
  PersonRemoved: () => "RemovedPerson",
  RoleChanged: () => "ChangedRole",
  TeamCreated: () => "CreatedTeam",
  TeamRenamed: () => "RenamedTeam",
  TeamDeleted: () => "DeletedTeam",
  TeamMemberAdded: () => "AddedTeamMember",
  TeamMemberRemoved: () => "RemovedTeamMember",
  DefinedRoleGranted: () => "GrantedDefinedRole",
  DefinedRoleRevoked: () => "RevokedDefinedRole",
  ConfirmFailed: () => "ImportFailed",
  TakeBackFailed: () => "TakeBackFailed",
  Uploaded: () => "UploadedAFile",
  RemovedOpen: () => "RemovedAnImport",
  RemovedAfterTakeBack: () => "RemovedAnImport",
  ReopenedAfterTakeBack: () => "ReopenedAnImport",
  ReopenedForRows: () => "ReopenedAnImport",
  ItemEdited: () => "EditedAnItem",
  Imported: () => "ImportedItems",
  TookBack: () => "TookBackAnImport",
  FinishedTakeBack: () => "FinishedACutOffTakeBack",
  FinishedImport: () => "FinishedACutOffImport"
})

/**
 * Short labels for the action column of the audit trail.
 *
 * @category constants
 */
export const actions = {
  cases: ActivityFact,
  en: {
    Matched: "Matched a column",
    MatchedWithTakeBacks: "Matched a column",
    Downloaded: "Downloaded rows not imported",
    ReviewDownload: "Prepared a Review CSV",
    AskedForView: "Asked for a view",
    SuggestionsByModel: "Asked for suggestions",
    SuggestionsByRules: "Asked for suggestions",
    PersonAdded: "Added a person",
    PersonRemoved: "Removed a person",
    RoleChanged: "Changed a role",
    TeamCreated: "Created a team",
    TeamRenamed: "Renamed a team",
    TeamDeleted: "Deleted a team",
    TeamMemberAdded: "Added someone to a team",
    TeamMemberRemoved: "Removed someone from a team",
    DefinedRoleGranted: "Granted a defined role",
    DefinedRoleRevoked: "Revoked a defined role",
    ConfirmFailed: "Import failed, nothing was written",
    TakeBackFailed: "Take-back failed, nothing was changed",
    Uploaded: "Uploaded a file",
    RemovedOpen: "Removed an import",
    RemovedAfterTakeBack: "Removed an import",
    ReopenedAfterTakeBack: "Reopened an import",
    ReopenedForRows: "Reopened an import",
    ItemEdited: "Edited an item",
    Imported: "Imported items",
    TookBack: "Took back an import",
    FinishedTakeBack: "Finished a take-back late",
    FinishedImport: "Finished an import late"
  },
  es: {
    Matched: modelEntry({
      text: "Emparejó una columna",
      sourceHash: "9bc9c08ad5fde0f7f196c8b972dc2ed7d985701fee20af4beae2cc82eb45f402",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchedWithTakeBacks: modelEntry({
      text: "Emparejó una columna",
      sourceHash: "9bc9c08ad5fde0f7f196c8b972dc2ed7d985701fee20af4beae2cc82eb45f402",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Downloaded: modelEntry({
      text: "Descargó filas no importadas",
      sourceHash: "1b595e48dece546965ed1dcfec5e39116f3af3451f744b6f676d7d95abc17827",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AskedForView: modelEntry({
      text: "Solicitó una vista",
      sourceHash: "caa06f84ef384ac96c23d48b33354011da86be02f829b94cfb31740e2a7b658e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SuggestionsByModel: modelEntry({
      text: "Solicitó sugerencias",
      sourceHash: "06ecb6753ad006b56ba2a1d58d339892052790bccbcf6a2f8293d7dc8400c2cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SuggestionsByRules: modelEntry({
      text: "Solicitó sugerencias",
      sourceHash: "06ecb6753ad006b56ba2a1d58d339892052790bccbcf6a2f8293d7dc8400c2cd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PersonAdded: modelEntry({
      text: "Añadió a una persona",
      sourceHash: "256a2eae0272a5961d16b1b11a9f7c053be63df7a8b7a0e8da0ff43aa994072d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PersonRemoved: modelEntry({
      text: "Eliminó a una persona",
      sourceHash: "457ef0f17d2c4927377cd306c5678917d6131334cc6d149150b2ef87da6e99ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RoleChanged: modelEntry({
      text: "Cambió un rol",
      sourceHash: "e3708642cbce2a46ed786d11daac615aa36e4e03dc818bf85b57992848ec4e93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ConfirmFailed: modelEntry({
      text: "La importación falló, no se escribió nada",
      sourceHash: "d700b5cec9848ba1ae89ab18ca309eed819de6dbf131157486bc90dd5b0e3f08",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TakeBackFailed: modelEntry({
      text: "Retirada fallida; no se cambió nada",
      sourceHash: "ae4b995613e18bbf7fa173064f4b1516ee3a29e123824d4e8138e9df5710dc4c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Uploaded: modelEntry({
      text: "Se subió un archivo",
      sourceHash: "29f3f092be8466b961f5b0494411cc678a86198bf898d23abd8eb411d4f0d7c6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RemovedOpen: modelEntry({
      text: "Se eliminó una importación",
      sourceHash: "e605c1ba0599e2f5621e8b244dc59c824a777796cc177aa18d65e72e3a1135e9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RemovedAfterTakeBack: modelEntry({
      text: "Se eliminó una importación",
      sourceHash: "e605c1ba0599e2f5621e8b244dc59c824a777796cc177aa18d65e72e3a1135e9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReopenedAfterTakeBack: modelEntry({
      text: "Se reabrió una importación",
      sourceHash: "4ac674aadb611548e34c24ba976a5aa0e9a3e521b06814b6c5dacd13c984b2ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReopenedForRows: modelEntry({
      text: "Se reabrió una importación",
      sourceHash: "4ac674aadb611548e34c24ba976a5aa0e9a3e521b06814b6c5dacd13c984b2ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ItemEdited: modelEntry({
      text: "Se editó un artículo",
      sourceHash: "a863d59a5930f161d1a5102db1303aa9ef8a340cefceaeba6bf60c6c4e84d367",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Imported: modelEntry({
      text: "Artículos importados",
      sourceHash: "8e257a29e1a82eadee07380cfb8ab64365bd323ce88d0db845b70f85b84af0fd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TookBack: modelEntry({
      text: "Se retiró una importación",
      sourceHash: "be7ce02e681498c2e5c4d8284a180a6f4c8e32d87ab76ea2ec154f9281e5ec52",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReviewDownload: modelEntry({
      text: "Se preparó un CSV de revisión",
      sourceHash: "348529c38824a95e63c79ecffa97c8177fb2f1e700f133a9ec4f7166067fdf15",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TeamCreated: modelEntry({
      text: "Se creó un equipo",
      sourceHash: "8c2b311a88e5c1100bfba3e139e69e1062e4544be4f4328abbfec9399fc2b9ac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamRenamed: modelEntry({
      text: "Cambió el nombre de un equipo",
      sourceHash: "fa4454c5d0b7276dcff0c98626a1bf8776f0c40537ee5c684325acc0aa614aac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamDeleted: modelEntry({
      text: "Eliminó un equipo",
      sourceHash: "016404443e0b076c0adadaa47cdbe7359dac08f6d524c47098a6f57d8ab65b26",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamMemberAdded: modelEntry({
      text: "Añadió a alguien a un equipo",
      sourceHash: "2a7f8680af5712d297e3c5c2d1d88dc8ddb03024e97c0f0ac062a1a06335d4de",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamMemberRemoved: modelEntry({
      text: "Quitó a alguien de un equipo",
      sourceHash: "f823266aaa973780289c552c3905af5c6fdb6fb0f113e41c83f7faa714c487c9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    DefinedRoleGranted: modelEntry({
      text: "Concedió un rol definido",
      sourceHash: "d5fa3e1e305c2a8141dbd32f4939af92fb2e9289774c8dbd07835d2b868ac8b8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    DefinedRoleRevoked: modelEntry({
      text: "Revocó un rol definido",
      sourceHash: "85a02bed8499cb887a566e2f902e906dcaab4a4244be4d1e7fde31912af89b3f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    FinishedTakeBack: modelEntry({
      text: "Finalizó con retraso una retirada",
      sourceHash: "fc19f3cf4b6c8b8bee5d8665f20ba9b53b0ee71ccd48abe554d8ddcd3d0d6df1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    FinishedImport: modelEntry({
      text: "Finalizó con retraso una importación",
      sourceHash: "a8d69fa3b7f8d6472a72f95592a78f247d04e8b81fd3c38c4875a1c1688413b0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ActivityFact>

/**
 * Messages describing the recorded facts behind an audit action.
 *
 * @category constants
 */
export const details = {
  cases: ActivityFact,
  en: {
    Matched: "{$parts}",
    MatchedWithTakeBacks: "{$parts}; took back {$takeBacks}",
    Downloaded:
      ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 row}}\n* {{{$fileName}: {$rows} rows}}",
    ReviewDownload:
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
    TeamCreated: "{$team}",
    TeamRenamed: "{$from} to {$to}",
    TeamDeleted: "{$team}",
    TeamMemberAdded: "{$name} to {$team}",
    TeamMemberRemoved: "{$name} from {$team}",
    DefinedRoleGranted: "{$name}: {$role}",
    DefinedRoleRevoked: "{$name}: {$role}",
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
    TookBack: "{$fileName}: removed {$removed}{$restored}{$kept}",
    FinishedTakeBack: "{$fileName}: removed {$removed}{$restored}{$kept}",
    // The confirm's own line stands beside this one with the same counts, so this one says it is the same import.
    FinishedImport:
      ".input {$created :integer useGrouping=never}\n{{Same import of {$fileName}, now finished: created {$created} items{$updated}}}"
  },
  es: {
    Matched: modelEntry({
      text: "{$parts}",
      sourceHash: "f1843d2df68ac0c346467133081a2612a4f659dd1d4a28219107d6b6003db03e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchedWithTakeBacks: modelEntry({
      text: "{$parts}; retirados: {$takeBacks}",
      sourceHash: "de658bcaceb2926f9930d8c224d876731c87fd1ae2b01a5f287c4b01e1812c26",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Downloaded: modelEntry({
      text: ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 fila}}\n* {{{$fileName}: {$rows} filas}}",
      sourceHash: "6978334b40cdc746a68b47662a4e6f6c187d1c76e06474ab19a7a0e8e7c0f976",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AskedForView: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$table}: 1 cambio en la vista, respondido por {$model}}}\n* {{{$table}: {$count} cambios en la vista, respondidos por {$model}}}",
      sourceHash: "f3d2c13f11afb9bcf04af1362b9ad4583066dc975f4efeb4337be86d49414ec5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SuggestionsByModel: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$fileName}: 1 sugerencia para la revisión, respondida por {$model}; no se cambió nada}}\n* {{{$fileName}: {$count} sugerencias para la revisión, respondidas por {$model}; no se cambió nada}}",
      sourceHash: "23b2c3c6ae89f0aff6de3e4d928e4595eb96441759f236ee94b71c5960763b56",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SuggestionsByRules: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{{$fileName}: 1 sugerencia para la revisión, respondida por las reglas, sin modelo; no se cambió nada}}\n* {{{$fileName}: {$count} sugerencias para la revisión, respondidas por las reglas, sin modelo; no se cambió nada}}",
      sourceHash: "981d589d0a055174ca58609d514b5fc3b598005a410f70bc1501f3297d1a8982",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PersonAdded: modelEntry({
      text: "{$name} como {$role}",
      sourceHash: "77a0e46952d6e7855466ab79dbf6fb86b0db7b2a47c2a992027aeb2be71ada0d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PersonRemoved: modelEntry({
      text: "{$name} ({$role})",
      sourceHash: "4abfe3b72cd08990288bfe56dc29e3a8c8ba16ecd4692808890a812f5216c62d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RoleChanged: modelEntry({
      text: "{$name}: de {$from} a {$to}",
      sourceHash: "c9ab1ced5e45bb836909cce667a515606adc5c35f7c0b22de09d522b454db52f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ConfirmFailed: modelEntry({
      text: "{$fileName}",
      sourceHash: "cc1f9a20181a91e8fa046c1276e17f4abd9670042114aaf9ed8c97800ec0a85f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    TakeBackFailed: modelEntry({
      text: "{$fileName}",
      sourceHash: "cc1f9a20181a91e8fa046c1276e17f4abd9670042114aaf9ed8c97800ec0a85f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Uploaded: modelEntry({
      text: ".input {$rows :integer useGrouping=never}\n{{{$fileName}: {$rows} filas en preparación, todavía no se ha importado nada}}",
      sourceHash: "e98191277f176f02b6a6dd6663668993742e7c9a3a35a5b10e729abd175c5fd8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RemovedOpen: modelEntry({
      text: ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 fila, todavía no se había importado nada}}\n* {{{$fileName}: {$rows} filas, todavía no se había importado nada}}",
      sourceHash: "b536042861285ff43e64decb84eb2be79750838772e767647389cf1f14955843",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RemovedAfterTakeBack: modelEntry({
      text: ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 fila, todos los elementos que creó habían sido retirados}}\n* {{{$fileName}: {$rows} filas, todos los elementos que crearon habían sido retirados}}",
      sourceHash: "bb2bc130a739e84f457b33af9c9c004d82950b7598669b943e3a2cf78c46f219",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReopenedAfterTakeBack: modelEntry({
      text: "{$fileName}: para revisar de nuevo tras haber sido retirado",
      sourceHash: "47fe046838ce258c86254ae1ec28a88222e4fce4e1942c7a60ab0229f17dee18",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReopenedForRows: modelEntry({
      text: "{$fileName}: para corregir las filas que no se importaron",
      sourceHash: "aa45dcc268d21a1f8e7c55fc08ab2d9d40c339fa8e6bd85c6ba62c2afd50f057",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ItemEdited: modelEntry({
      text: "{$sku} {$name}",
      sourceHash: "707d1b628765da00436b57c2ef7db5484a36cc31123b9381ee4320db87ba290d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Imported: modelEntry({
      text: ".input {$created :integer useGrouping=never}\n{{Se crearon {$created} artículos{$updated} desde {$fileName}}}",
      sourceHash: "73f8d7479e5d5fe12d9fc55d9db7315c9c04b2f0ddcc2e0477dfa90db70288c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FinishedImport: modelEntry({
      text: ".input {$created :integer useGrouping=never}\n{{La misma importación de {$fileName}, ya terminada: se crearon {$created} artículos{$updated}}}",
      sourceHash: "d80479ef1b9331bb0b6da8a172a7b456bb1e0774a1d082330860dabeb26eb209",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    TookBack: modelEntry({
      text: "{$fileName}: se quitaron {$removed}{$restored}{$kept}",
      sourceHash: "6cc0ac92581cefe88db927efac194828d057811212822d7c68c599945d992d5a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReviewDownload: modelEntry({
      text: ".input {$rows :integer useGrouping=never}\n.match $rows\n1 {{{$fileName}: 1 fila}}\n* {{{$fileName}: {$rows} filas}}",
      sourceHash: "6978334b40cdc746a68b47662a4e6f6c187d1c76e06474ab19a7a0e8e7c0f976",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TeamCreated: modelEntry({
      text: "{$team}",
      sourceHash: "f266a528df7bd6b7fbe7db6884a98bbbc76eb55788f16a7c3215e8dc3a433000",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamRenamed: modelEntry({
      text: "{$from} a {$to}",
      sourceHash: "8b290fafd27633e80b910b3785738c35bba926e69c80b71a9e7c201787b58a91",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamDeleted: modelEntry({
      text: "{$team}",
      sourceHash: "f266a528df7bd6b7fbe7db6884a98bbbc76eb55788f16a7c3215e8dc3a433000",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamMemberAdded: modelEntry({
      text: "{$name} a {$team}",
      sourceHash: "e38c20e4183745035c6ba73b941b76eaa365bb88a829462b2247b6e63e1d99c8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    TeamMemberRemoved: modelEntry({
      text: "{$name} de {$team}",
      sourceHash: "621c4d9795ba5a4e04b323d0d8b48b728834f0380d778943dea645e9905a04b6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    DefinedRoleGranted: modelEntry({
      text: "{$name}: {$role}",
      sourceHash: "89bbffaa79db59ab0ddded7fede1711a60f7927ec0b1b2748706a181315bbab3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    DefinedRoleRevoked: modelEntry({
      text: "{$name}: {$role}",
      sourceHash: "89bbffaa79db59ab0ddded7fede1711a60f7927ec0b1b2748706a181315bbab3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    FinishedTakeBack: modelEntry({
      text: "{$fileName}: se quitaron {$removed}{$restored}{$kept}",
      sourceHash: "6cc0ac92581cefe88db927efac194828d057811212822d7c68c599945d992d5a",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    })
  },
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

/**
 * The audit catalogs included in the edition recorded with an import.
 *
 * @category constants
 */
export const activityBooks = { actions, details, counts, matchParts, matchCounts }
/**
 * Render the action label and detail of one audit event for the reader.
 *
 * @category formatting
 */
export const sayActivity = (words: WordsShape) => (fact: ActivityFact) => ({
  action: words.say(fact, actions),
  detail: words.say(fact, details)
})
