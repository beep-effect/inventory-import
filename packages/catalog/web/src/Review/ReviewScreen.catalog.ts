/**
 * The headings, actions, counts and status words of the import review.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"
import type { WordsShape } from "@beep/locale/Words"

import type { ProblemKindId } from "@inventory/catalog-contract/Import/values/ProblemKindId.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../internal/identity.ts"

/**
 * Messages and parameters used by the inventory Review screen.
 *
 * @see {@link ReviewScreen.Encoded} for the cases tagged `MatchCleared` and `MatchAgain` among others
 * @category models
 */
export const ReviewScreen = S.TaggedUnion({
  MatchCleared: { field: S.String },
  MatchAgain: { field: S.String },
  MatchGiven: { field: S.String, other: S.String },
  MatchGivenAndRead: { field: S.String, other: S.String },
  MatchActorCleared: { by: S.String, field: S.String },
  MatchActorAgain: { by: S.String, field: S.String },
  MatchActorGave: { by: S.String, field: S.String, other: S.String },
  MatchActorGaveAndRead: { by: S.String, field: S.String, other: S.String },
  MatchReadAgain: {},
  MatchReadNow: {},
  MatchTakenAccept: { count: S.Natural },
  MatchTakenStored: { count: S.Natural },
  MatchTakenTwin: { count: S.Natural },
  MatchTakenUndo: { count: S.Natural },
  MatchTakenWhere: { count: S.Natural, listed: S.String },
  MatchTakenLine: { lead: S.String, action: S.String, where: S.String },
  JoinLast: { first: S.String, last: S.String },
  DecisionSavedInstead: { decision: S.String },
  DecisionAnotherTab: { decision: S.String },
  NamedDecision: { row: S.String, decision: S.String },
  LinesLabel: {},
  ResolveFirst: { title: S.String },
  LinesTitle: { count: S.Natural },
  LinesSince: { count: S.Natural },
  LinesSaved: { count: S.Natural },
  LinesTabs: { count: S.Natural },
  LinesRefused: { count: S.Natural },
  MoreLines: { count: S.Natural },
  ActionAll: { action: S.String, count: S.Natural },
  UseMine: {},
  KeepTheirs: {},
  KeepSaved: {},
  KeepThisTab: {},
  UseClosedTab: {},
  UseClosedTabNumber: { number: S.Natural },
  DecisionLeftOut: {},
  DecisionKeptTwin: {},
  DecisionKeptStored: {},
  DecisionReplacedStored: {},
  DecisionAccepted: { fields: S.String },
  DecisionUndid: { fields: S.String },
  DecisionTyped: { field: S.String, value: S.String },
  DecisionTakenBack: {},
  NoDecision: {},
  DecisionNotSaved: { decision: S.String, reason: S.String },
  DecisionThisTab: { decision: S.String },
  DecisionYours: { decision: S.String },
  DecisionClosedTab: { decision: S.String },
  DecisionClosedTabNumber: { number: S.Natural, decision: S.String },
  DecisionWaiting: { decision: S.String },
  DecisionSince: { decision: S.String },
  DecisionSaved: { decision: S.String },
  DecisionNotSavedNote: { reason: S.String },
  DecisionOneRefusedHere: { decision: S.String },
  DecisionOneRefusedClosed: { decision: S.String },
  WaitForDecision: {},
  RowChangedAndStays: { place: S.String },
  RowChangedByAndStays: { place: S.String, name: S.String },
  HeldReading: {},
  HeldBehind: {},
  HeldBehindRead: {},
  HeldChanged: {},
  HeldApart: { count: S.Natural },
  HeldReady: { why: S.String },
  TrimValue: {},
  KeepOrReplace: {},
  KeepStored: {},
  ReplaceStored: {},
  StoredItem: {},
  ChooseField: { field: S.String },
  TypeField: { field: S.String },
  ShortenName: {},
  PickCategory: {},
  PickUnit: {},
  ChooseBoolean: {},
  ChooseNotActive: {},
  TypeTags: {},
  TypeDate: {},
  TypeAnotherSku: {},
  CorrectDimensions: {},
  CorrectVendors: {},
  ChoosePreferredVendor: {},
  ReasonMore: { first: S.String, count: S.Natural },
  SideMore: { details: S.String, count: S.Natural },
  DifferentValues: { count: S.Natural },
  FixDimensions: {},
  FixVendors: {},
  EditorTitle: { field: S.String, place: S.String },
  SuggestionFailed: {},
  SuggestionsRunning: {},
  DownloadFailed: {},
  ImportRefused: {},
  TakeBackChecking: {},
  TakeBackWriting: {},
  TakeBackUnavailable: {},
  Length: {},
  Width: {},
  Height: {},
  SaveDimensions: {},
  RemoveDimensions: {},
  SaveVendors: {},
  RemoveVendors: {},
  PreferredVendor: {},
  Preferred: {},
  VendorNumber: { number: S.Natural },
  VendorSku: {},
  LeadTime: {},
  RemoveVendor: { number: S.Natural },
  AddVendor: {},
  NothingImported: {},
  WouldReplace: {},
  MatchTakenLabel: {},
  MatchTakenTitle: { count: S.Natural },
  Dismiss: {},
  SaveAgain: {},
  ReviewLoading: {},
  ReadingImport: {},
  ReadingRows: { fileName: S.String, count: S.Natural },
  RowsOfFile: {},
  RowsOfFileLoading: {},
  ImportWaitsForUnsaved: {},
  ImportWaitsForSaving: {},
  ImportWaitsForDevice: { count: S.Natural },
  UnsavedCount: { count: S.Natural },
  UnsavedNote: { count: S.Natural },
  CheckWarnings: { count: S.Natural },
  KindMissing: {},
  KindColumn: {},
  KindStored: {},
  KindSku: {},
  KindName: {},
  KindCategory: {},
  KindUom: {},
  KindCost: {},
  KindNumber: {},
  KindDimensions: {},
  KindVendors: {},
  KindBoolean: {},
  KindDate: {},
  KindDiscontinued: {},
  KindTags: {},
  KindSpaces: {},
  KindChanged: {},
  KindClash: {},
  KindDuplicate: {},
  UnusedColumn: { label: S.String, count: S.Natural },
  UnusedColumns: { count: S.Natural },
  UnusedColumnsTitle: {},
  FilledRows: { count: S.Natural },
  FlaggedRows: { count: S.Natural },
  Row: { place: S.String },
  NoName: {},
  MoreRows: { count: S.Natural },
  RuleAnswer: {},
  Rule: {},
  Model: {},
  Empty: {},
  Or: { left: S.String, right: S.String },
  Asks: { who: S.String, values: S.String },
  ProposesHigh: { who: S.String, value: S.String },
  ProposesMedium: { who: S.String, value: S.String },
  ProposesScored: {
    who: S.String.annotateKey({ description: "The source proposing the value" }),
    value: S.String.annotateKey({ description: "The value the source proposes" })
  },
  FieldSku: {},
  FieldName: {},
  FieldDescription: {},
  FieldCategory: {},
  FieldUom: {},
  FieldUnitCost: {},
  FieldQuantityOnHand: {},
  FieldReorderPoint: {},
  FieldIsActive: {},
  FieldLotTracked: {},
  FieldTags: {},
  FieldFirstReceivedOn: {},
  FieldDiscontinuedOn: {},
  FieldDimensions: {},
  FieldVendors: {},
  Item: {},
  Items: {},
  Suggesting: {},
  Suggest: {},
  ReadFile: {},
  FixValue: {},
  Propose: {},
  Save: {},
  Settled: {},
  File: {},
  Sheet: {},
  UploadedBy: {},
  PreparedBy: {},
  Rules: {},
  FileStock: {},
  Stock: {},
  ImportNote: {},
  Close: {},
  ViewOnly: {},
  AnotherFile: {},
  Needs: {},
  Cannot: {},
  Ready: {},
  Out: {},
  All: {},
  Stored: {},
  Auto: {},
  Accepted: {},
  Kept: {},
  Edited: {},
  Chosen: {},
  NothingNew: {},
  NothingToImport: {},
  Title: { fileName: S.String },
  Read: { rows: S.Natural },
  FileRows: { fileRows: S.Natural, rows: S.Natural },
  Fixed: { count: S.Natural },
  UseColumn: { heading: S.String, field: S.String },
  ScoreLikelyRight: { percent: S.Natural.annotateKey({ description: "The score rounded to a whole percent" }) },
  Matching: { label: S.String }
}).pipe($I.annotate("ReviewScreen", { description: "Messages and parameters used by the inventory Review screen." }))
export type ReviewScreen = typeof ReviewScreen.Type
export declare namespace ReviewScreen {
  /**
   * A Review message tag and the parameters supplied by the screen.
   *
   * @see {@link ReviewScreen} for the schema that checks the cases tagged `MatchCleared` and `MatchAgain` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "MatchCleared"; readonly field: string }
    | { readonly _tag: "MatchAgain"; readonly field: string }
    | { readonly _tag: "MatchGiven"; readonly field: string; readonly other: string }
    | { readonly _tag: "MatchGivenAndRead"; readonly field: string; readonly other: string }
    | { readonly _tag: "MatchActorCleared"; readonly by: string; readonly field: string }
    | { readonly _tag: "MatchActorAgain"; readonly by: string; readonly field: string }
    | { readonly _tag: "MatchActorGave"; readonly by: string; readonly field: string; readonly other: string }
    | { readonly _tag: "MatchActorGaveAndRead"; readonly by: string; readonly field: string; readonly other: string }
    | { readonly _tag: "MatchReadAgain" }
    | { readonly _tag: "MatchReadNow" }
    | { readonly _tag: "MatchTakenAccept"; readonly count: number }
    | { readonly _tag: "MatchTakenStored"; readonly count: number }
    | { readonly _tag: "MatchTakenTwin"; readonly count: number }
    | { readonly _tag: "MatchTakenUndo"; readonly count: number }
    | { readonly _tag: "MatchTakenWhere"; readonly count: number; readonly listed: string }
    | { readonly _tag: "MatchTakenLine"; readonly lead: string; readonly action: string; readonly where: string }
    | { readonly _tag: "JoinLast"; readonly first: string; readonly last: string }
    | { readonly _tag: "DecisionSavedInstead"; readonly decision: string }
    | { readonly _tag: "DecisionAnotherTab"; readonly decision: string }
    | { readonly _tag: "NamedDecision"; readonly row: string; readonly decision: string }
    | { readonly _tag: "LinesLabel" }
    | { readonly _tag: "ResolveFirst"; readonly title: string }
    | { readonly _tag: "LinesTitle"; readonly count: number }
    | { readonly _tag: "LinesSince"; readonly count: number }
    | { readonly _tag: "LinesSaved"; readonly count: number }
    | { readonly _tag: "LinesTabs"; readonly count: number }
    | { readonly _tag: "LinesRefused"; readonly count: number }
    | { readonly _tag: "MoreLines"; readonly count: number }
    | { readonly _tag: "ActionAll"; readonly action: string; readonly count: number }
    | { readonly _tag: "UseMine" }
    | { readonly _tag: "KeepTheirs" }
    | { readonly _tag: "KeepSaved" }
    | { readonly _tag: "KeepThisTab" }
    | { readonly _tag: "UseClosedTab" }
    | { readonly _tag: "UseClosedTabNumber"; readonly number: number }
    | { readonly _tag: "DecisionLeftOut" }
    | { readonly _tag: "DecisionKeptTwin" }
    | { readonly _tag: "DecisionKeptStored" }
    | { readonly _tag: "DecisionReplacedStored" }
    | { readonly _tag: "DecisionAccepted"; readonly fields: string }
    | { readonly _tag: "DecisionUndid"; readonly fields: string }
    | { readonly _tag: "DecisionTyped"; readonly field: string; readonly value: string }
    | { readonly _tag: "DecisionTakenBack" }
    | { readonly _tag: "NoDecision" }
    | { readonly _tag: "DecisionNotSaved"; readonly decision: string; readonly reason: string }
    | { readonly _tag: "DecisionThisTab"; readonly decision: string }
    | { readonly _tag: "DecisionYours"; readonly decision: string }
    | { readonly _tag: "DecisionClosedTab"; readonly decision: string }
    | { readonly _tag: "DecisionClosedTabNumber"; readonly number: number; readonly decision: string }
    | { readonly _tag: "DecisionWaiting"; readonly decision: string }
    | { readonly _tag: "DecisionSince"; readonly decision: string }
    | { readonly _tag: "DecisionSaved"; readonly decision: string }
    | { readonly _tag: "DecisionNotSavedNote"; readonly reason: string }
    | { readonly _tag: "DecisionOneRefusedHere"; readonly decision: string }
    | { readonly _tag: "DecisionOneRefusedClosed"; readonly decision: string }
    | { readonly _tag: "WaitForDecision" }
    | { readonly _tag: "RowChangedAndStays"; readonly place: string }
    | { readonly _tag: "RowChangedByAndStays"; readonly place: string; readonly name: string }
    | { readonly _tag: "HeldReading" }
    | { readonly _tag: "HeldBehind" }
    | { readonly _tag: "HeldBehindRead" }
    | { readonly _tag: "HeldChanged" }
    | { readonly _tag: "HeldApart"; readonly count: number }
    | { readonly _tag: "HeldReady"; readonly why: string }
    | { readonly _tag: "TrimValue" }
    | { readonly _tag: "KeepOrReplace" }
    | { readonly _tag: "KeepStored" }
    | { readonly _tag: "ReplaceStored" }
    | { readonly _tag: "StoredItem" }
    | { readonly _tag: "ChooseField"; readonly field: string }
    | { readonly _tag: "TypeField"; readonly field: string }
    | { readonly _tag: "ShortenName" }
    | { readonly _tag: "PickCategory" }
    | { readonly _tag: "PickUnit" }
    | { readonly _tag: "ChooseBoolean" }
    | { readonly _tag: "ChooseNotActive" }
    | { readonly _tag: "TypeTags" }
    | { readonly _tag: "TypeDate" }
    | { readonly _tag: "TypeAnotherSku" }
    | { readonly _tag: "CorrectDimensions" }
    | { readonly _tag: "CorrectVendors" }
    | { readonly _tag: "ChoosePreferredVendor" }
    | { readonly _tag: "ReasonMore"; readonly first: string; readonly count: number }
    | { readonly _tag: "SideMore"; readonly details: string; readonly count: number }
    | { readonly _tag: "DifferentValues"; readonly count: number }
    | { readonly _tag: "FixDimensions" }
    | { readonly _tag: "FixVendors" }
    | { readonly _tag: "EditorTitle"; readonly field: string; readonly place: string }
    | { readonly _tag: "SuggestionFailed" }
    | { readonly _tag: "SuggestionsRunning" }
    | { readonly _tag: "DownloadFailed" }
    | { readonly _tag: "ImportRefused" }
    | { readonly _tag: "TakeBackChecking" }
    | { readonly _tag: "TakeBackWriting" }
    | { readonly _tag: "TakeBackUnavailable" }
    | { readonly _tag: "Length" }
    | { readonly _tag: "Width" }
    | { readonly _tag: "Height" }
    | { readonly _tag: "SaveDimensions" }
    | { readonly _tag: "RemoveDimensions" }
    | { readonly _tag: "SaveVendors" }
    | { readonly _tag: "RemoveVendors" }
    | { readonly _tag: "PreferredVendor" }
    | { readonly _tag: "Preferred" }
    | { readonly _tag: "VendorNumber"; readonly number: number }
    | { readonly _tag: "VendorSku" }
    | { readonly _tag: "LeadTime" }
    | { readonly _tag: "RemoveVendor"; readonly number: number }
    | { readonly _tag: "AddVendor" }
    | { readonly _tag: "NothingImported" }
    | { readonly _tag: "WouldReplace" }
    | { readonly _tag: "MatchTakenLabel" }
    | { readonly _tag: "MatchTakenTitle"; readonly count: number }
    | { readonly _tag: "Dismiss" }
    | { readonly _tag: "SaveAgain" }
    | { readonly _tag: "ReviewLoading" }
    | { readonly _tag: "ReadingImport" }
    | { readonly _tag: "ReadingRows"; readonly fileName: string; readonly count: number }
    | { readonly _tag: "RowsOfFile" }
    | { readonly _tag: "RowsOfFileLoading" }
    | { readonly _tag: "ImportWaitsForUnsaved" }
    | { readonly _tag: "ImportWaitsForSaving" }
    | { readonly _tag: "ImportWaitsForDevice"; readonly count: number }
    | { readonly _tag: "UnsavedCount"; readonly count: number }
    | { readonly _tag: "UnsavedNote"; readonly count: number }
    | { readonly _tag: "CheckWarnings"; readonly count: number }
    | { readonly _tag: "KindMissing" }
    | { readonly _tag: "KindColumn" }
    | { readonly _tag: "KindStored" }
    | { readonly _tag: "KindSku" }
    | { readonly _tag: "KindName" }
    | { readonly _tag: "KindCategory" }
    | { readonly _tag: "KindUom" }
    | { readonly _tag: "KindCost" }
    | { readonly _tag: "KindNumber" }
    | { readonly _tag: "KindDimensions" }
    | { readonly _tag: "KindVendors" }
    | { readonly _tag: "KindBoolean" }
    | { readonly _tag: "KindDate" }
    | { readonly _tag: "KindDiscontinued" }
    | { readonly _tag: "KindTags" }
    | { readonly _tag: "KindSpaces" }
    | { readonly _tag: "KindChanged" }
    | { readonly _tag: "KindClash" }
    | { readonly _tag: "KindDuplicate" }
    | { readonly _tag: "UnusedColumn"; readonly label: string; readonly count: number }
    | { readonly _tag: "UnusedColumns"; readonly count: number }
    | { readonly _tag: "UnusedColumnsTitle" }
    | { readonly _tag: "FilledRows"; readonly count: number }
    | { readonly _tag: "FlaggedRows"; readonly count: number }
    | { readonly _tag: "Row"; readonly place: string }
    | { readonly _tag: "NoName" }
    | { readonly _tag: "MoreRows"; readonly count: number }
    | { readonly _tag: "RuleAnswer" }
    | { readonly _tag: "Rule" }
    | { readonly _tag: "Model" }
    | { readonly _tag: "Empty" }
    | { readonly _tag: "Or"; readonly left: string; readonly right: string }
    | { readonly _tag: "Asks"; readonly who: string; readonly values: string }
    | { readonly _tag: "ProposesHigh"; readonly who: string; readonly value: string }
    | { readonly _tag: "ProposesMedium"; readonly who: string; readonly value: string }
    | { readonly _tag: "ProposesScored"; readonly who: string; readonly value: string }
    | { readonly _tag: "FieldSku" }
    | { readonly _tag: "FieldName" }
    | { readonly _tag: "FieldDescription" }
    | { readonly _tag: "FieldCategory" }
    | { readonly _tag: "FieldUom" }
    | { readonly _tag: "FieldUnitCost" }
    | { readonly _tag: "FieldQuantityOnHand" }
    | { readonly _tag: "FieldReorderPoint" }
    | { readonly _tag: "FieldIsActive" }
    | { readonly _tag: "FieldLotTracked" }
    | { readonly _tag: "FieldTags" }
    | { readonly _tag: "FieldFirstReceivedOn" }
    | { readonly _tag: "FieldDiscontinuedOn" }
    | { readonly _tag: "FieldDimensions" }
    | { readonly _tag: "FieldVendors" }
    | { readonly _tag: "Item" }
    | { readonly _tag: "Items" }
    | { readonly _tag: "Suggesting" }
    | { readonly _tag: "Suggest" }
    | { readonly _tag: "ReadFile" }
    | { readonly _tag: "FixValue" }
    | { readonly _tag: "Propose" }
    | { readonly _tag: "Save" }
    | { readonly _tag: "Settled" }
    | { readonly _tag: "File" }
    | { readonly _tag: "Sheet" }
    | { readonly _tag: "UploadedBy" }
    | { readonly _tag: "PreparedBy" }
    | { readonly _tag: "Rules" }
    | { readonly _tag: "FileStock" }
    | { readonly _tag: "Stock" }
    | { readonly _tag: "ImportNote" }
    | { readonly _tag: "Close" }
    | { readonly _tag: "ViewOnly" }
    | { readonly _tag: "AnotherFile" }
    | { readonly _tag: "Needs" }
    | { readonly _tag: "Cannot" }
    | { readonly _tag: "Ready" }
    | { readonly _tag: "Out" }
    | { readonly _tag: "All" }
    | { readonly _tag: "Stored" }
    | { readonly _tag: "Auto" }
    | { readonly _tag: "Accepted" }
    | { readonly _tag: "Kept" }
    | { readonly _tag: "Edited" }
    | { readonly _tag: "Chosen" }
    | { readonly _tag: "NothingNew" }
    | { readonly _tag: "NothingToImport" }
    | { readonly _tag: "Title"; readonly fileName: string }
    | { readonly _tag: "Read"; readonly rows: number }
    | { readonly _tag: "FileRows"; readonly fileRows: number; readonly rows: number }
    | { readonly _tag: "Fixed"; readonly count: number }
    | { readonly _tag: "UseColumn"; readonly heading: string; readonly field: string }
    | { readonly _tag: "ScoreLikelyRight"; readonly percent: number }
    | { readonly _tag: "Matching"; readonly label: string }
}

/**
 * Catalog entries for Review controls, headings and counts.
 *
 * @category constants
 */
export const reviewScreen = {
  cases: ReviewScreen,
  en: {
    MatchCleared: "The column of {$field} was cleared",
    MatchAgain: "{$field} was matched again",
    MatchGiven: "The column of {$field} was given to {$other}",
    MatchGivenAndRead: "The column of {$field} was given to {$other}, and {$field} now reads another",
    MatchActorCleared: "{$by} cleared the column of {$field}",
    MatchActorAgain: "{$by} matched {$field} again",
    MatchActorGave: "{$by} gave the column of {$field} to {$other}",
    MatchActorGaveAndRead: "{$by} gave the column of {$field} to {$other}, and {$field} now reads another",
    MatchReadAgain: "Each row shows what it reads now, to decide again.",
    MatchReadNow: "Each row shows what it reads now.",
    MatchTakenAccept:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 accepted proposal was taken back}}\n* {{{$count} accepted proposals were taken back}}",
    MatchTakenStored:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 keep-or-replace answer was taken back}}\n* {{{$count} keep-or-replace answers were taken back}}",
    MatchTakenTwin:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row kept over its twin was taken back}}\n* {{{$count} rows kept over their twins were taken back}}",
    MatchTakenUndo:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 undone fix was taken back}}\n* {{{$count} undone fixes were taken back}}",
    MatchTakenWhere:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{, on row {$listed}}}\n* {{, on rows {$listed}}}",
    MatchTakenLine: "{$lead}: {$action}{$where}.",
    JoinLast: "{$first} and {$last}",
    DecisionSavedInstead: "(saved instead: {$decision})",
    DecisionAnotherTab: "{$decision}, in another tab of yours",
    NamedDecision: "{$row}: you {$decision}",
    LinesLabel: "Rows that wait for you",
    ResolveFirst: "Nothing was imported: {$title} first.",
    LinesTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row waits for you}}\n* {{{$count} rows wait for you}}",
    LinesSince:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row was decided since by someone else or another tab: pick whose decision stands.}}\n* {{{$count} rows were decided since by someone else or another tab: pick whose decision stands.}}",
    LinesSaved:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row is saved otherwise than you decided: pick which decision stands.}}\n* {{{$count} rows are saved otherwise than you decided: pick which decision stands.}}",
    LinesTabs:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row was decided otherwise in a tab of yours that is closed: pick which decision stands.}}\n* {{{$count} rows were decided otherwise in a tab of yours that is closed: pick which decision stands.}}",
    LinesRefused:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row could not be saved: decide it again in the review, or dismiss the line.}}\n* {{{$count} rows could not be saved: decide each again in the review, or dismiss the line.}}",
    MoreLines:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Show 1 more row}}\n* {{Show more of the {$count} rows left}}",
    ActionAll: "{$action} for all {$count}",
    UseMine: "Use mine",
    KeepTheirs: "Keep theirs",
    KeepSaved: "Keep what is saved",
    KeepThisTab: "Keep this tab's",
    UseClosedTab: "Use the closed tab's",
    UseClosedTabNumber: "Use closed tab {$number}'s",
    DecisionLeftOut: "left out",
    DecisionKeptTwin: "kept over the other row with its SKU",
    DecisionKeptStored: "kept the stored item",
    DecisionReplacedStored: "replaced the stored item",
    DecisionAccepted: "accepted the proposal for {$fields}",
    DecisionUndid: "undid the fix for {$fields}",
    DecisionTyped: "typed {$field}: {$value}",
    DecisionTakenBack: "took your decision back",
    NoDecision: "no decision",
    DecisionNotSaved: "{$decision} (not saved: {$reason})",
    DecisionThisTab: "This tab: {$decision}.",
    DecisionYours: "Yours: {$decision}.",
    DecisionClosedTab: "Your closed tab: {$decision}.",
    DecisionClosedTabNumber: "Your closed tab {$number}: {$decision}.",
    DecisionWaiting: "This tab: {$decision} (being saved).",
    DecisionSince: "decided since by someone else or another tab: {$decision}.",
    DecisionSaved: "saved now: {$decision}.",
    DecisionNotSavedNote: "Not saved: {$reason}",
    DecisionOneRefusedHere: "you {$decision}.",
    DecisionOneRefusedClosed: "in a closed tab you {$decision}.",
    WaitForDecision: "What to keep can be picked once this tab's decision of it is saved.",
    RowChangedAndStays: "Row {$place} was changed and stays",
    RowChangedByAndStays: "Row {$place} was changed by {$name} and stays",
    HeldReading:
      "Nothing was imported: the import changed while you were reviewing. Its newer version is being read; import again once it is shown.",
    HeldBehind: "Nothing was imported yet: the import is still being read. Press Import again in a moment.",
    HeldBehindRead: "Nothing was imported yet. The import has now been read: press Import again.",
    HeldChanged: "the import changed while you were reviewing.",
    HeldApart:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 row is decided otherwise since you pressed Import.}}\n* {{{$count} rows are decided otherwise since you pressed Import.}}",
    HeldReady:
      "Nothing was imported: {$why} The review and its totals below show the import as it is now. Check them, then import again.",
    TrimValue: "the value without its spaces",
    KeepOrReplace: "Keep or replace",
    KeepStored: "Keep the stored item",
    ReplaceStored: "Replace it with this row",
    StoredItem: "Stored item",
    ChooseField: "Choose {$field}",
    TypeField: "Type the {$field}",
    ShortenName: "Shorten the name",
    PickCategory: "Pick a category",
    PickUnit: "Pick a unit",
    ChooseBoolean: "Choose true or false",
    ChooseNotActive: "Choose not active",
    TypeTags: "Type the tags",
    TypeDate: "Type the date",
    TypeAnotherSku: "Type another SKU",
    CorrectDimensions: "Correct the dimensions, or clear them",
    CorrectVendors: "Correct the vendors, or clear them",
    ChoosePreferredVendor: "Choose the preferred vendor",
    ReasonMore: "{$first} And {$count} more.",
    SideMore: "{$details} and {$count} more",
    DifferentValues:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 value differs}}\n* {{{$count} values differ}}",
    FixDimensions: "Fix dimensions",
    FixVendors: "Fix vendors",
    EditorTitle: "{$field}, row {$place}",
    SuggestionFailed: "No suggestions were made.",
    SuggestionsRunning: "Suggestions are already being worked out for this file.",
    DownloadFailed: "The file was not saved.",
    ImportRefused: "That did not work",
    TakeBackChecking: "Checking whether this import can be taken back.",
    TakeBackWriting: "Wait for the items to finish saving before taking back this import.",
    TakeBackUnavailable: "Could not check whether this import can be taken back. Reload to try again.",
    Length: "Length",
    Width: "Width",
    Height: "Height",
    SaveDimensions: "Save dimensions",
    RemoveDimensions: "Remove dimensions",
    SaveVendors: "Save vendors",
    RemoveVendors: "Remove vendors",
    PreferredVendor: "Preferred vendor",
    Preferred: "Preferred",
    VendorNumber: "Vendor {$number}",
    VendorSku: "Vendor SKU",
    LeadTime: "Lead time (days)",
    RemoveVendor: "Remove vendor {$number}",
    AddVendor: "Add a vendor",
    NothingImported: "Nothing was imported",
    WouldReplace: "Importing would replace:",
    MatchTakenLabel: "Decisions a match took back",
    MatchTakenTitle:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{A match took decisions back}}\n* {{Matches took decisions back}}",
    Dismiss: "Dismiss",
    SaveAgain: "Save again",
    ReviewLoading: "The review, loading",
    ReadingImport: "Reading the import",
    ReadingRows:
      ".input {$count :integer}\n.match $count\n1 {{Reading the 1 row of {$fileName}}}\n* {{Reading the {$count} rows of {$fileName}}}",
    RowsOfFile: "Rows of the file",
    RowsOfFileLoading: "Rows of the file, loading",
    ImportWaitsForUnsaved: "A decision above the review is not saved. Settle it there, then press Import again.",
    ImportWaitsForSaving: "A decision is still being saved. Press Import again in a moment.",
    ImportWaitsForDevice:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 choice or undo you made on this device may not be in this import yet. Settle it in the offline workspace, then press Import again.}}\n* {{{$count} choices or undos you made on this device may not be in this import yet. Settle them in the offline workspace, then press Import again.}}",
    UnsavedCount:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 decision is not saved yet}}\n* {{{$count} decisions are not saved yet}}",
    UnsavedNote:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{The server did not take it. It is kept in this browser and sent with your next decision, or now. Where someone decided that row otherwise meanwhile, you are asked which stands.}}\n* {{The server did not take them. They are kept in this browser and sent with your next decision, or now. Where someone decided one of those rows otherwise meanwhile, you are asked which stands.}}",
    CheckWarnings:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Check this before you import}}\n* {{Check these {$count} things before you import}}",
    KindMissing: "Missing",
    KindColumn: "No column",
    KindStored: "SKU in use",
    KindSku: "SKU",
    KindName: "Name",
    KindCategory: "Category",
    KindUom: "Unit",
    KindCost: "Cost",
    KindNumber: "Number",
    KindDimensions: "Dimensions",
    KindVendors: "Vendors",
    KindBoolean: "True or false",
    KindDate: "Date",
    KindDiscontinued: "Discontinued",
    KindTags: "Tags",
    KindSpaces: "Spaces",
    KindChanged: "Stored differs",
    KindClash: "SKU clash",
    KindDuplicate: "Copy",
    UnusedColumn:
      ".input {$count :integer}\n.match $count\n1 {{“{$label}” is not imported (1 row has a value)}}\n* {{“{$label}” is not imported ({$count} rows have a value)}}",
    UnusedColumns:
      ".input {$count :integer}\n.match $count\n1 {{1 column is not imported}}\n* {{{$count} columns are not imported}}",
    UnusedColumnsTitle: "Columns not imported",
    FilledRows: ".input {$count :integer}\n.match $count\n1 {{1 row has a value}}\n* {{{$count} rows have a value}}",
    FlaggedRows: ".input {$count :integer}\n.match $count\n1 {{1 row}}\n* {{{$count} rows}}",
    Row: "Row {$place}",
    NoName: "no name",
    MoreRows: "{$count} more rows are not listed here. Choose a problem kind or search to ask about fewer.",
    RuleAnswer: "Answered by the rules: the same checks the review and the confirm run.",
    Rule: "A rule",
    Model: "The model",
    Empty: "empty",
    Or: "{$left} or {$right}",
    Asks: "{$who} asks: {$values}?",
    ProposesHigh: "{$who} proposes {$value} (high confidence).",
    ProposesMedium: "{$who} proposes {$value} (medium confidence).",
    ProposesScored: "{$who} proposes {$value}.",
    FieldSku: "SKU",
    FieldName: "Name",
    FieldDescription: "Description",
    FieldCategory: "Category",
    FieldUom: "Unit of measure",
    FieldUnitCost: "Unit cost",
    FieldQuantityOnHand: "Quantity on hand",
    FieldReorderPoint: "Reorder point",
    FieldIsActive: "Active",
    FieldLotTracked: "Lot tracked",
    FieldTags: "Tags",
    FieldFirstReceivedOn: "First received",
    FieldDiscontinuedOn: "Discontinued on",
    FieldDimensions: "Dimensions",
    FieldVendors: "Vendors",
    Item: "item",
    Items: "items",
    Suggesting: "Suggesting fixes",
    Suggest: "Suggest fixes",
    ReadFile: "Read the file: its headings, rows and notes",
    FixValue: "Fix a value written another way: spaces, capitals, a $ sign, yes for true, a date written out",
    Propose: "Propose a reading of a value that has more than one",
    Save: "Save each decision as you make it",
    Settled: "Never import a row you have not settled",
    File: "File",
    Sheet: "Sheet",
    UploadedBy: "Uploaded by",
    PreparedBy: "Prepared by",
    Rules: "The fixed rules",
    FileStock: "Stock value in the file",
    Stock: "Stock value",
    ImportNote:
      "Each row becomes a new item. A SKU already there is skipped; if its values differ, you choose to keep or replace it.",
    Close: "Close this import",
    ViewOnly: "View only. An editor can import.",
    AnotherFile: "Choose another file",
    Needs: "Needs a decision",
    Cannot: "Cannot import",
    Ready: "Ready",
    Out: "Left out",
    All: "All",
    Stored: "Already there",
    Auto: "Auto-fixed",
    Accepted: "Accepted",
    Kept: "Kept",
    Edited: "Edited",
    Chosen: "Chosen",
    NothingNew: "Nothing new: this file is already in",
    NothingToImport: "Nothing here can be imported",
    Title: "Review {$fileName}",
    Read: "{$rows} rows read",
    FileRows: "{$fileRows} rows in the file, {$rows} items",
    Fixed: "{$count} values fixed automatically",
    UseColumn: "Use column “{$heading}” for {$field}",
    ScoreLikelyRight: "{$percent}% likely right",
    Matching: "Matching {$label}"
  },
  es: {
    KindMissing: modelEntry({
      text: "Falta",
      sourceHash: "6be36ca49ee85210c5d1ad9c377d90a9859c66d889110a2a5b0dccd390d12e20",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindColumn: modelEntry({
      text: "Sin columna",
      sourceHash: "d4e2353fffa7a7be33b0e9314fd1f9935e39fd59338b70d333c738df7f1b49b9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindStored: modelEntry({
      text: "SKU en uso",
      sourceHash: "c1998f073bd0c6e35ba31c79798e6d0c7e7bd8c8c1a049b7d265132090cad852",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindSku: modelEntry({
      text: "SKU",
      sourceHash: "f88ba99c9b342767aca28a216f553424e3c8c1c0e9266808a592e5c46835fbf6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindName: modelEntry({
      text: "Nombre",
      sourceHash: "dcd1d5223f73b3a965c07e3ff5dbee3eedcfedb806686a05b9b3868a2c3d6d50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindCategory: modelEntry({
      text: "Categoría",
      sourceHash: "292c06f0045a45d044be282b132b7055ae224e18e02b523a451d8ea96fadfd24",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindUom: modelEntry({
      text: "Unidad",
      sourceHash: "4e545960f1bffc134026127ef92963e136ec84b24bb2a6103c0731a64843a40b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindCost: modelEntry({
      text: "Costo",
      sourceHash: "204a5eb2cd28bcfdf3be9f8c765948e9e831609e3c57048cdbd6b8a94cf49126",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindNumber: modelEntry({
      text: "Número",
      sourceHash: "bd82cf16699be29ec05cbb763199c12f0dced428dde8381dbdd31c1d5dd0e8d4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindDimensions: modelEntry({
      text: "Dimensiones",
      sourceHash: "914182d5e25f69e140a41e919664e5d16d3a9f67414c8cb1494b8ead668cd906",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindVendors: modelEntry({
      text: "Proveedores",
      sourceHash: "720b6017f2e9067c4a77d277075a684a7d0e8e4c2445a772b2d1f3ce28d30e6b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindBoolean: modelEntry({
      text: "true o false",
      sourceHash: "67c38c7093b9bc3725310fbd382a24601d2f806cdcbe7d3f5e05ec31a2da1d63",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindDate: modelEntry({
      text: "Fecha",
      sourceHash: "99c40ab405926cb5ad1def9cff4d7ce624f8f8abfff4e85f655347fcb949d08e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindDiscontinued: modelEntry({
      text: "Descontinuado",
      sourceHash: "c095a14ff4c584f4822f1542512f3a028dbd1b76a96865f10b364f03a52f668d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindTags: modelEntry({
      text: "Etiquetas",
      sourceHash: "1331275bc537b4c2bf1e46f7275677967515342e30b572e6852fa6f51b831fe8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindSpaces: modelEntry({
      text: "Espacios",
      sourceHash: "077a293d126313a494b9137894f60bda03d2df22dbb69c8b1c6a345922b501ec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindChanged: modelEntry({
      text: "Difiere del almacenado",
      sourceHash: "4815a5b7c6eb679a21861d326d5f3fc5d68e06216dd41fe435ea6fc768efba39",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindClash: modelEntry({
      text: "Conflicto de SKU",
      sourceHash: "48a52e9b6124d44e17c18f2b393fa8347c1be7e0d89882d14d830ddf9b36573a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KindDuplicate: modelEntry({
      text: "Copia",
      sourceHash: "e21f935f11d7e966dbbae78da9daa378fe8142a14e7c0cd7434183005faa6c5c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FlaggedRows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila}}\n* {{{$count} filas}}",
      sourceHash: "e0d740161e54bfffdda86c5a0d9f162b9e09387cdab6bb41058bb6c481bc8643",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Row: modelEntry({
      text: "Fila {$place}",
      sourceHash: "6304845002f4133d32371e9fd3868e13e55546457a9a5f5023de994dce4b7ce9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoName: modelEntry({
      text: "sin nombre",
      sourceHash: "f208e82414ce8f6532575e32a59413154cd94f2b64f219c8f98970d3e18b6af1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MoreRows: modelEntry({
      text: "{$count} filas más no se muestran aquí. Elija un tipo de problema o busque para preguntar sobre menos.",
      sourceHash: "2199362c4f0e0f67c15a9ef5d77738dafbce1d826b5ade9cf91495a5939cc59c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RuleAnswer: modelEntry({
      text: "Respondido por las reglas: las mismas comprobaciones que ejecutan la revisión y la confirmación.",
      sourceHash: "68574b65eab76ed576d97cd92b715b5973692ff4a3eb9145d83a79b619061aa1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Rule: modelEntry({
      text: "Una regla",
      sourceHash: "7d8673879fe3a7e9cc1f4aff736b4b0b794e35c3a55c60b9643b5c33c7f51a51",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Model: modelEntry({
      text: "El modelo",
      sourceHash: "1ba70b3e6cfc2bb1a67dbf4795b4d17115b4334fbf96d681e0a9fecc37de3e37",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "vacío",
      sourceHash: "2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Or: modelEntry({
      text: "{$left} o {$right}",
      sourceHash: "921e3849153b12da56daf7ba1f2f9c6d2d2998f146a86dd94f606912512490ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Asks: modelEntry({
      text: "{$who} pregunta: {$values}?",
      sourceHash: "4b88801e079b06b9b1dfe425b0d61b7fd027cdf140cad5502127e3e28dfc0a06",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ProposesHigh: modelEntry({
      text: "{$who} propone {$value} (confianza alta).",
      sourceHash: "33058c603f8a47928e6bbdb97721ac62a62675851a7eaa6f41996392a469339b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ProposesMedium: modelEntry({
      text: "{$who} propone {$value} (confianza media).",
      sourceHash: "cb199bf4ca4dabf3d4c2585754e88159d3b913fc075f0d64f5c9ec70f7111d4f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldSku: modelEntry({
      text: "SKU",
      sourceHash: "f88ba99c9b342767aca28a216f553424e3c8c1c0e9266808a592e5c46835fbf6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldName: modelEntry({
      text: "Nombre",
      sourceHash: "dcd1d5223f73b3a965c07e3ff5dbee3eedcfedb806686a05b9b3868a2c3d6d50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldDescription: modelEntry({
      text: "Descripción",
      sourceHash: "526e0087cc3f254d9f86f6c7d8e23d954c4dfda2b312efc29194ae8a860106ba",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldCategory: modelEntry({
      text: "Categoría",
      sourceHash: "292c06f0045a45d044be282b132b7055ae224e18e02b523a451d8ea96fadfd24",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldUom: modelEntry({
      text: "Unidad de medida",
      sourceHash: "72d85474a77b2526575d1ca0cff5da9b8fe1562b78f08c1d8d3050eb523e611a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldUnitCost: modelEntry({
      text: "Costo unitario",
      sourceHash: "3fe16d8944047a2158bcd29770d06faf625f200614a80cf25c80979835b968a6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldQuantityOnHand: modelEntry({
      text: "Cantidad en existencia",
      sourceHash: "69c89d4117d083bfb0ee6f9c541c911502cbf02e4a58be81d5998578a5493bf4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldReorderPoint: modelEntry({
      text: "Punto de reorden",
      sourceHash: "00bafaf6da0eb5282d091e4143948bfef56e124fde9f313b11b9a2dff37085a2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldIsActive: modelEntry({
      text: "Activo",
      sourceHash: "92340695899bd2d86223e4a007620e0d6502fc0e08809773634c7e0743764a9c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldLotTracked: modelEntry({
      text: "Seguimiento por lote",
      sourceHash: "d620eccb2063ba9e06d360637ac8e01fca1a6e82085b737921720c9ccd4b2a3b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldTags: modelEntry({
      text: "Etiquetas",
      sourceHash: "1331275bc537b4c2bf1e46f7275677967515342e30b572e6852fa6f51b831fe8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldFirstReceivedOn: modelEntry({
      text: "Primera recepción",
      sourceHash: "f24027a60b43e07d44dd65a7e4b965f78a12e14af7b42464377875992325e566",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldDiscontinuedOn: modelEntry({
      text: "Descontinuado el",
      sourceHash: "160e49340788edeaec61103b2eb2b429ed2814d544494648549446501829a33e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldDimensions: modelEntry({
      text: "Dimensiones",
      sourceHash: "914182d5e25f69e140a41e919664e5d16d3a9f67414c8cb1494b8ead668cd906",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FieldVendors: modelEntry({
      text: "Proveedores",
      sourceHash: "720b6017f2e9067c4a77d277075a684a7d0e8e4c2445a772b2d1f3ce28d30e6b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Item: modelEntry({
      text: "artículo",
      sourceHash: "4a33eacd5fa65f2b2e2871cd131286b53c415b131666d71173bb6e3fe59361b3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Items: modelEntry({
      text: "artículos",
      sourceHash: "5f3c4f8580d392e422e7c2f6802674ac27966c98d95c39696e4b2490168e5488",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Suggesting: modelEntry({
      text: "Sugiriendo correcciones",
      sourceHash: "eada2face66cfe0e061cede71e242132621234dd7c9cb5432a2d94b16e238c69",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Suggest: modelEntry({
      text: "Sugerir correcciones",
      sourceHash: "f13b7c3fa7f871bedc9bd63a7235398d15bd2063d4660695872e309b4c395778",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReadFile: modelEntry({
      text: "Leer el archivo: sus encabezados, filas y notas",
      sourceHash: "85e74eb835987456e6a6ac00f0beee20af0fd331609fea839225fafcae4532d6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FixValue: modelEntry({
      text: "Corregir un valor escrito de otra forma: espacios, mayúsculas, un signo $, sí en lugar de true, una fecha escrita con letras",
      sourceHash: "336ef5e53150e38d7e9359e90edfb135400a31601d59ddd6789ef23a91e20007",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Propose: modelEntry({
      text: "Proponer una lectura de un valor que tiene más de una",
      sourceHash: "cba1e66796926ae9991f12b70f5f3559cb688710ed576d33afcb0b567d46ca85",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Save: modelEntry({
      text: "Guardar cada decisión a medida que la tomas",
      sourceHash: "f4d9d96a090721c4c9fe51d4b2b8fce343379587b9090c0f29fa1865873767f0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Settled: modelEntry({
      text: "Nunca importes una fila que no hayas resuelto",
      sourceHash: "3957f53fc6d2fb9d3cccf6f2be3315ce266b748365d2683cdc3f61e75ad34244",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    File: modelEntry({
      text: "Archivo",
      sourceHash: "50009ce1da4d15e1c4a04024df691eed5f0d598e2c4c67092f205366d0adf99e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Sheet: modelEntry({
      text: "Hoja",
      sourceHash: "54bf0ebbfb3e0e37f0176d95b0419f19c437e15cd2730ae68ab20e47dd553369",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UploadedBy: modelEntry({
      text: "Subido por",
      sourceHash: "1e5f4e9b5c455b2bb26be38ea42702eb4995dd16726c0138d2edea218b4242da",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    PreparedBy: modelEntry({
      text: "Preparado por",
      sourceHash: "1bb8ca64720e8e80daaba7266146f9b5cbd17445e73e818cf39b497cf7f2016b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Rules: modelEntry({
      text: "Las reglas fijas",
      sourceHash: "e1bcf15a4f5188bab686e90370715d923a72642de297151f27c5ad996c51e16e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FileStock: modelEntry({
      text: "Valor de stock en el archivo",
      sourceHash: "0a0e1fb8dbae135574d0a2b4c25368b2bd28f5f45e1732420b59953e5d0f14db",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Stock: modelEntry({
      text: "Valor de stock",
      sourceHash: "b315593d3900374754d22068eeda7398d952685b08268ab45b1da079e9bb8aee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ImportNote: modelEntry({
      text: "Cada fila se convierte en un artículo nuevo. Un SKU que ya existe se omite; si sus valores son distintos, usted elige conservarlo o reemplazarlo.",
      sourceHash: "bd3a98b0400d15818bb0210d4907e874249b717c7d363e8abd4353f826fe1bcc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Close: modelEntry({
      text: "Cerrar esta importación",
      sourceHash: "47be470e989871b19be615412976a0d9373db9c764c0e3f5f268acac1b98f86c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ViewOnly: modelEntry({
      text: "Solo lectura. Un editor puede importar.",
      sourceHash: "0811dc5259a1d4c4fcdef485d6b5f1b8a1703e9a3ba1ecfa9f6ac0cf9612cf6e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AnotherFile: modelEntry({
      text: "Elegir otro archivo",
      sourceHash: "26eac8f8c95b6a861b74e865b4582b2f735353368a0c0cca8888b1131755e957",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Needs: modelEntry({
      text: "Necesita una decisión",
      sourceHash: "11cbeb183b8b6bbfa5cd803a67048de2d64d084ad6d54144fe39752066e3f864",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Cannot: modelEntry({
      text: "No se puede importar",
      sourceHash: "7ea20deffc9bff1ebe06b01ba11d12e3b8055ad7cb1c72870b501881b112fa4d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Ready: modelEntry({
      text: "Listo",
      sourceHash: "5fa7aac5375c5815787fba3f49559f9b45b14023147ce0652803387974144e5f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Out: modelEntry({
      text: "Quedaron fuera",
      sourceHash: "d9287c9fc2d4f1920b2cd63e2b1c03f62d5467191acbff73989671cf97fe4bc9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    All: modelEntry({
      text: "Todos",
      sourceHash: "a52ace420f2175d08b1577a1bea5445e36801229c074ef9ed6c55a73401fd9c2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Stored: modelEntry({
      text: "Ya estaban",
      sourceHash: "b3245801ba28071735b9a8e59e66e4bd98fb9ad443dfe711a75022199d75226a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Auto: modelEntry({
      text: "Corregidos automáticamente",
      sourceHash: "ef688cdecce7d0b8319c2b6da237ec539608e1180fb7f7ff47f75a5f927082dd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Accepted: modelEntry({
      text: "Aceptados",
      sourceHash: "a00fb0c50741f81bb51d35b4475a4357f8039aabd896a21036bc516839401595",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Kept: modelEntry({
      text: "Conservados",
      sourceHash: "c159e7465c1ab24cd6efabb03d87f48f72368f560d5d2718edfa9e4a5a670c36",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Edited: modelEntry({
      text: "Editados",
      sourceHash: "7117f0807129493fd1f4d6942340d55e82980ef0a82bf629871829666824c7b3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Chosen: modelEntry({
      text: "Elegidos",
      sourceHash: "c6da331eadbee0e237eaedbe73fa22f346ab18f5780654787130398129d4b30e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NothingNew: modelEntry({
      text: "Nada nuevo: este archivo ya está incluido",
      sourceHash: "9ffe5124a9db13192fe548e5536081430423b414e92877805c497860a9767979",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NothingToImport: modelEntry({
      text: "No hay nada aquí que se pueda importar",
      sourceHash: "55109d34378152267c29be4920f94eaf0ab45446d7a7c5c3d674b604503ca542",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Title: modelEntry({
      text: "Revisar {$fileName}",
      sourceHash: "06165eb6ebca7ebb7c718dc85e49f772ef3f3aa3442266fdbf2670f484774394",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Read: modelEntry({
      text: "{$rows} filas leídas",
      sourceHash: "4f90fe83aa8b26533d1f340ac4c1376ca37c65dc9527cf529c7d8b7da1d44e44",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FileRows: modelEntry({
      text: "{$fileRows} filas en el archivo, {$rows} elementos",
      sourceHash: "16f07cccffedcdecd51bfc149a4bac8bfbfec2503e67c7dbcdd4e68871387918",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Fixed: modelEntry({
      text: "{$count} valores corregidos automáticamente",
      sourceHash: "5d27c7565e19c81fb1409e574f92aa750f67f6077a3bbe77fac700b9c4b18b4d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UseColumn: modelEntry({
      text: "Usar la columna “{$heading}” para {$field}",
      sourceHash: "335e7cd93168bbc54550ee13ece02155e0aa45f07f3b81f959dd254f9a7b8696",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Matching: modelEntry({
      text: "Coincidencia de {$label}",
      sourceHash: "e7433c37470a36561c0ac3c1acc31f9b988abea913f06d337ecc8ce9cd133584",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnusedColumn: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{“{$label}” no se importa (1 fila tiene un valor)}}\n* {{“{$label}” no se importa ({$count} filas tienen un valor)}}",
      sourceHash: "5f5e8da9e048b47c9e8fe27bc58c6074ca4e3aa12e847a4c49a1f4e134e2978a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UnusedColumns: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 columna no se importa}}\n* {{{$count} columnas no se importan}}",
      sourceHash: "d6f8fe888074d7fc7d29fc5132caec02f2c7cd0025eb64f6f587bb7cba91de89",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    UnusedColumnsTitle: modelEntry({
      text: "Columnas que no se importan",
      sourceHash: "35c88f4082da1e7af62071850f1e38a882d758b7bf8a4c97cc03a2d14f559331",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    FilledRows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila tiene un valor}}\n* {{{$count} filas tienen un valor}}",
      sourceHash: "7c75b30a652176b920606eaf4a7de6cd1a8f06e63d4eee52f83d62f7dd2b4a9a",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    MatchCleared: modelEntry({
      text: "Se borró la columna de {$field}",
      sourceHash: "4f6dcd844cf343ef77e933bee08327ac339c0b2790c07bfbd92967249d07a983",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchAgain: modelEntry({
      text: "Se volvió a emparejar {$field}",
      sourceHash: "d4400223cefd02aeba8914e9776a9437f4ea9e8de05c811bd5f400edfc3dc5e5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchGiven: modelEntry({
      text: "La columna de {$field} se asignó a {$other}",
      sourceHash: "06636846ade452165ca963a9f201f282d40f317b2548954f18c395aa4de827d9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchGivenAndRead: modelEntry({
      text: "La columna de {$field} se asignó a {$other}, y {$field} ahora muestra otro valor",
      sourceHash: "afb0836c66c4dba0adce06788dee1024d6559473ca80604c42989200d7e86485",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchActorCleared: modelEntry({
      text: "{$by} borró la columna de {$field}",
      sourceHash: "ff33684bbcfc5e97e733e19ad78d360876371e439814eeadc04d1e56c9d2f7d8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchActorAgain: modelEntry({
      text: "{$by} volvió a emparejar {$field}",
      sourceHash: "467f7ea88480294ab3dee451ec6c308d29d24cb65e77f74ac5e9d6eeaacaba4d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchActorGave: modelEntry({
      text: "{$by} asignó la columna de {$field} a {$other}",
      sourceHash: "4e8cc9af75da4cf52777921dfe749f7b0b10a433389d3f519356e37d0d435343",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchActorGaveAndRead: modelEntry({
      text: "{$by} asignó la columna de {$field} a {$other}, y {$field} ahora muestra otro valor",
      sourceHash: "6c16c7c2b8854ad5f4ddca9bbb086b5cf052db85015f40f6b6e32a71412f6a87",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchReadAgain: modelEntry({
      text: "Cada fila muestra lo que lee ahora, para que usted vuelva a decidir.",
      sourceHash: "7ad5e17d99de506a6443b21159b5ec08185ed40f7b317ffdf80721dc9982c67b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchReadNow: modelEntry({
      text: "Cada fila muestra lo que lee ahora.",
      sourceHash: "91c63331f08e36afa8329fb4f6c385fce7ac73dc6b715f7ddb9a439c952edae3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenAccept: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 propuesta aceptada fue retirada}}\n* {{{$count} propuestas aceptadas fueron retiradas}}",
      sourceHash: "7969f6ac4cba3c1cb33d08f6f90fde69b78398465f8c649903400281a4f4e742",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenStored: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 respuesta de conservar o reemplazar fue retirada}}\n* {{{$count} respuestas de conservar o reemplazar fueron retiradas}}",
      sourceHash: "32d93e099b26efca42e0dd6bc4eaf5bdd7f04ff8b5e7fd3b579b3a890607c4ac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenTwin: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila conservada frente a su gemela fue retirada}}\n* {{{$count} filas conservadas frente a sus gemelas fueron retiradas}}",
      sourceHash: "abda58c9539e89502cd723adf68864a9596b117a91bd806b5a51619421ba26b6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenUndo: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 corrección deshecha fue retirada}}\n* {{{$count} correcciones deshechas fueron retiradas}}",
      sourceHash: "c798cd69a31e2b0b25746a7f653a62b10d7208ede7c4e7c048b4908a48287620",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenWhere: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{, en la fila {$listed}}}\n* {{, en las filas {$listed}}}",
      sourceHash: "ed1922206977ced6db0f7c94349b31c7db45e8ae8b9d8027ea032747818fe428",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenLine: modelEntry({
      text: "{$lead}: {$action}{$where}.",
      sourceHash: "2e7a57809f8b8b8e2152897d99eaf34d9fcc1257e3e8e71301183ade50018089",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    JoinLast: modelEntry({
      text: "{$first} y {$last}",
      sourceHash: "8982b8bc23071aaeddb001796fa9bbedc1a3586b734d735595eee39416e1dc3a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionSavedInstead: modelEntry({
      text: "(guardado en su lugar: {$decision})",
      sourceHash: "7249f28aff64f0d5c742b9c7bf2e871e42051fb0548273d27bc435116fea51fc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionAnotherTab: modelEntry({
      text: "{$decision}, en otra pestaña suya",
      sourceHash: "297e2d64265ce95f3aa79a7501ca60a19bf213f00634d641ed034ac83437c007",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    NamedDecision: modelEntry({
      text: "{$row}: usted {$decision}",
      sourceHash: "956f0ce5eca6e208ae27a2bd4b2b212fa7cf0b32e80f88929ebada669bf46114",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesLabel: modelEntry({
      text: "Filas que esperan su decisión",
      sourceHash: "0acbbfd33b8120e9e49db19e99756ce0fdf22483cfd534f9edf3f2674666a41a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ResolveFirst: modelEntry({
      text: "No se importó nada: primero {$title}.",
      sourceHash: "4aa6e39fb82466518391c3fb09caa3126462283101ba1929a8c2de1bd5e20df9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesTitle: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila espera su decisión}}\n* {{{$count} filas esperan su decisión}}",
      sourceHash: "c2ee5a92c37866df76cf5b3e116a17aa9f717306efa7d0a5ba1f1a640457d627",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesSince: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila fue decidida después por otra persona o en otra pestaña: elija de quién es la decisión que prevalece.}}\n* {{{$count} filas fueron decididas después por otra persona o en otra pestaña: elija de quién es la decisión que prevalece.}}",
      sourceHash: "0e1e6e4be888311486c5c13ebe94eff807863c11b8a1ac33c5a56ad0e43b5011",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesSaved: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila está guardada de forma distinta a lo que usted decidió: elija qué decisión se mantiene.}}\n* {{{$count} filas están guardadas de forma distinta a lo que usted decidió: elija qué decisión se mantiene.}}",
      sourceHash: "cc6f83342c7f53178645f04925b71ce2a5b98a10693114acc5e9c7fa9705b436",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesTabs: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila se decidió de otra forma en una pestaña suya que está cerrada: elija qué decisión se mantiene.}}\n* {{{$count} filas se decidieron de otra forma en una pestaña suya que está cerrada: elija qué decisión se mantiene.}}",
      sourceHash: "460d4ee4d15eb3845eb346560ea37f1a82ecb1faac1531977c9d32af3d83f8c9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LinesRefused: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila no se pudo guardar: vuelva a decidirla en la revisión o descarte la línea.}}\n* {{{$count} filas no se pudieron guardar: vuelva a decidir cada una en la revisión o descarte la línea.}}",
      sourceHash: "daaebfc6ed99c914f12a01ae90af68e9e3408bc910723e78c9bad1e58b49997c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MoreLines: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Mostrar 1 fila más}}\n* {{Mostrar más de las {$count} filas restantes}}",
      sourceHash: "cbaed8bb0f8a4e2585e2002343be89768bf17fdb7f3298eae7c244aa1bd1e122",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionAll: modelEntry({
      text: "{$action} para todas las {$count}",
      sourceHash: "88253641dd50828b24ee22cc09b6e977ce8d0ccaa464651a6d867c24d74d2f41",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UseMine: modelEntry({
      text: "Usar la mía",
      sourceHash: "4c57a42dbbc8ee71a9aee8504ce9a68bab02d9b79d00bf54ca458ece7da18bd9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeepTheirs: modelEntry({
      text: "Mantener las de ellos",
      sourceHash: "ef2f68d68ec2d5f364348459a604250827ef90e987b133af0ea768a70cd98f79",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeepSaved: modelEntry({
      text: "Conservar lo guardado",
      sourceHash: "0bc769cc8057bab18cbf7be02c36dccc9e39f320c5223e0244135c8a6f83873d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeepThisTab: modelEntry({
      text: "Conservar la de esta pestaña",
      sourceHash: "9b675e45db886e7e3475d255f5825e1a536556f768ac04f59b9d1a1137dfedd9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UseClosedTab: modelEntry({
      text: "Usar la de la pestaña cerrada",
      sourceHash: "f3a820f641808020f063c4042e8b46294f517ba8aca68dfb5b547455af317807",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UseClosedTabNumber: modelEntry({
      text: "Usar la de la pestaña cerrada {$number}",
      sourceHash: "c6296ae3347b1d23c13c4ae16f3f8917b48ba89d1ed19cb2d7a295a3d59ff551",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionLeftOut: modelEntry({
      text: "omitida",
      sourceHash: "d12276c2c1eaef1441db3e2471f62f5693b24f87bb1f0619292bb89481d89755",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionKeptTwin: modelEntry({
      text: "conservado en lugar de la otra fila con su SKU",
      sourceHash: "b7941254adabc0c98a9ca5a4b7126c7400d51a28f9b7afa983f29bae2fc39a9d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionKeptStored: modelEntry({
      text: "se conservó el artículo almacenado",
      sourceHash: "d24dd005f65f8b412bac24fbce6785bcc5580587a07f9e7965c0693172c53cdc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionReplacedStored: modelEntry({
      text: "se reemplazó el artículo almacenado",
      sourceHash: "daabb4fea92d9c342a1702c353ac5e89efb76adad46dcf9a237317e8c15697f7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionAccepted: modelEntry({
      text: "aceptó la propuesta para {$fields}",
      sourceHash: "8e33a647739ed53d9a4e30031816375795e9d6ca564f981b1cd620801e77c08f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionUndid: modelEntry({
      text: "deshizo la corrección de {$fields}",
      sourceHash: "69f9b7c52c4fa7b7469bc017ec8ffc5f41a759d9fede40834ffc10bcd3003487",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionTyped: modelEntry({
      text: "escribió {$field}: {$value}",
      sourceHash: "bf81d8725fdb79b0903bb287b71191ad2e65116332cee139c060941248d4d3d0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionTakenBack: modelEntry({
      text: "retiró su decisión",
      sourceHash: "66067c35494e63e078d31e9696ca72d4a9c6ee2c5cff979fa656cb8665c8bedd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    NoDecision: modelEntry({
      text: "sin decisión",
      sourceHash: "1cc4a3519acf83bc31730ae37d080e25e3320654a8afa84336d8dcd422208663",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionNotSaved: modelEntry({
      text: "{$decision} (no guardado: {$reason})",
      sourceHash: "0f7c86ca8bd107639f325f1b7793034a6019d4e3f2df852cde8007caf75e1227",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionThisTab: modelEntry({
      text: "Esta pestaña: {$decision}.",
      sourceHash: "a7d6fbc11af3d0aba4b39832caf88243c65a807a2824aefe84a7ccc8ae30f77b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionYours: modelEntry({
      text: "Suya: {$decision}.",
      sourceHash: "f473a682a44dd2f7a71d48d10e454d21ae1070dc2db61f8c347fc94fb7f74248",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionClosedTab: modelEntry({
      text: "Su pestaña cerrada: {$decision}.",
      sourceHash: "76fb7bf3aa04ee78f4e6635cd4b15e90301df9bc8eb729e56cfed84abe15e032",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionClosedTabNumber: modelEntry({
      text: "Su pestaña cerrada {$number}: {$decision}.",
      sourceHash: "34373457a8aa34390a3d6a47fb1765b3125df35a681487f9e9e05eadb7cb7ec3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionWaiting: modelEntry({
      text: "Esta pestaña: {$decision} (guardándose).",
      sourceHash: "a49fd95398f85c041a11b1cf1ad00277d38cc6171062abf508d4e3d43ae38f90",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionSince: modelEntry({
      text: "decidido desde entonces por otra persona u otra pestaña: {$decision}.",
      sourceHash: "bf152f39ac8a6c829ad17efe8fdcf88f2697c643744364447f5bae0eb337de29",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionSaved: modelEntry({
      text: "guardado ahora: {$decision}.",
      sourceHash: "926485f4540984f40d2d4887a1f3d0029ddc91efaacc0e99cf6bb4f54c61cea2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionNotSavedNote: modelEntry({
      text: "No guardado: {$reason}",
      sourceHash: "f08c563ff99e5bf09d63c8cbe0c24bdd08575e8e3f0c3090fb5688a19ff4341a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionOneRefusedHere: modelEntry({
      text: "usted {$decision}.",
      sourceHash: "c3a858008600c3460a6b3699cd15648f14a60af3884a5937f2332f49992afcc0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionOneRefusedClosed: modelEntry({
      text: "en una pestaña cerrada usted {$decision}.",
      sourceHash: "381943a1b0e6d8f12a07ef834c5deaefc528a3097807c6825d765d6d9b204d78",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WaitForDecision: modelEntry({
      text: "Puede elegir qué conservar cuando se guarde la decisión de esta pestaña sobre ello.",
      sourceHash: "40b70b19c03ac02b5a503527a123fb334b50ef6656aec192be3e77a183fbe7e2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeldReading: modelEntry({
      text: "No se importó nada: la importación cambió mientras usted la revisaba. Se está leyendo su versión más reciente; vuelva a importar cuando se muestre.",
      sourceHash: "4457b71e56c71ac34e30b20cadac446635d82ddd02dfdc0c4644dd26dc3dba04",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeldBehind: modelEntry({
      text: "Todavía no se importó nada: la importación aún se está leyendo. Vuelva a pulsar Importar en un momento.",
      sourceHash: "a8557cc5087cbdf451938ed2d6d2fd994050643a5ce4cd9a65f6d3fd70c7dd19",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-30",
      reviewed: false
    }),
    HeldBehindRead: modelEntry({
      text: "Todavía no se importó nada. La importación ya se leyó: vuelva a pulsar Importar.",
      sourceHash: "5e8dfe3213441986e6d0fa49a24e7f3e9fc5685ea71a244a8b2fb42ea12fb801",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-30",
      reviewed: false
    }),
    HeldChanged: modelEntry({
      text: "la importación cambió mientras usted la revisaba.",
      sourceHash: "b36c1c060f34ee8423d8aa6717f4d0ba11bbf0bff5a556a1356d6ad10ca50383",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeldApart: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 fila está decidida de otra forma desde que pulsó Importar.}}\n* {{{$count} filas están decididas de otra forma desde que pulsó Importar.}}",
      sourceHash: "3b8869445d50f0d92e5c0eaa18d6d5bd6d4734be5392ae5533d11b80d6ba1b86",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeldReady: modelEntry({
      text: "No se importó nada: {$why} La revisión y sus totales a continuación muestran la importación tal como está ahora. Revíselos y luego vuelva a importar.",
      sourceHash: "b7a54342b5845b52a5877e114289575c15fee129a659fbbbbc2932727a0bcfd2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TrimValue: modelEntry({
      text: "el valor sin sus espacios",
      sourceHash: "d460970a710bf66a754396ee0400a6e4e4fed53fb06449cbad1d891e5788ce36",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeepOrReplace: modelEntry({
      text: "Mantener o reemplazar",
      sourceHash: "1de65cf8ca8a84b0cfa2a3d30e760d2970f4cc3195b505ecf5580c6186a39a0f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeepStored: modelEntry({
      text: "Conservar el artículo almacenado",
      sourceHash: "97e3b484931a5ddfb84bc699c36f1c3522bfc26b9c1d36c91176c663d9bfa107",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReplaceStored: modelEntry({
      text: "Reemplazarlo con esta fila",
      sourceHash: "ab570ccc5ef2342df87e990eb78fb85fbf53d740b2b4ce73ebe850807a7d1fce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    StoredItem: modelEntry({
      text: "Artículo almacenado",
      sourceHash: "ff8de52043611f89935e8a26dbae00c3c17966c389214c08bdbb38625193a0f8",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseField: modelEntry({
      text: "Elija {$field}",
      sourceHash: "14a9b8f0fd8d3a1bebdfe90fb4337bf1d6098901a686334bcf9b0545c9f35187",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeField: modelEntry({
      text: "Escriba el {$field}",
      sourceHash: "25e98751acf0755c0f2b5d85fbf205904ba03d2806b27a6218e99b1db0333cce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ShortenName: modelEntry({
      text: "Acorte el nombre",
      sourceHash: "717d4ad1c10a0054f2772341afc02da7b17da5626b91886d71e814b01aba06cc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PickCategory: modelEntry({
      text: "Elija una categoría",
      sourceHash: "966d84b5ff124ce87568a5782ad06b136235db674a3ac5487b05842681fbfe11",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PickUnit: modelEntry({
      text: "Elija una unidad",
      sourceHash: "a3d6df6521d0c51aa63b181fb6e2c9211eec5dff13c970ff137fed1912417f78",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseBoolean: modelEntry({
      text: "Elija true o false",
      sourceHash: "e545adc3769da4fa47d8ac68af1fe84c607dc98fd4da6b2c29c75cd3f832faee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseNotActive: modelEntry({
      text: "Elija no activo",
      sourceHash: "c8358511406178d1edaf9a0db575caba5aa17989f6af5130288a7da6eab24e39",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeTags: modelEntry({
      text: "Escriba las etiquetas",
      sourceHash: "6af92de8bbf0ace9acce338987f90f4ae62c9feec05c57b5b595e90078089be6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeDate: modelEntry({
      text: "Escriba la fecha",
      sourceHash: "33ca86a3616c83d05f194f306d24ad3959ffbfdf7777da1ed00fe816dd7a6e86",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeAnotherSku: modelEntry({
      text: "Escriba otro SKU",
      sourceHash: "ced02998d8746c94cdd33b7ad8bdf9fa3e89b29f1c5e2702a2495b906621adcf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CorrectDimensions: modelEntry({
      text: "Corrija las dimensiones o bórrelas",
      sourceHash: "e78003f436fedb18aaf270c496df1fb2e0a6bf7d1c60b264f70bd476559435ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CorrectVendors: modelEntry({
      text: "Corrija los proveedores o bórrelos",
      sourceHash: "7876069f2d93751dc21e5b51b75494168b6a7fb1d935fe1260ecf4a7ea621c5f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChoosePreferredVendor: modelEntry({
      text: "Elija el proveedor preferido",
      sourceHash: "6ab04a11b3ce0db9b7182870dc148b40b9e86c960646790aa34e8464afe15f51",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReasonMore: modelEntry({
      text: "{$first} y {$count} más.",
      sourceHash: "df313fda52a676cce6a9fd6b5b4212a6cf30a8cb62096e72987b56dfdce09937",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SideMore: modelEntry({
      text: "{$details} y {$count} más",
      sourceHash: "f941125758abeba3d77aeb4a1ce8ff515167b3ec2a5e3c723298446bfed6347a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DifferentValues: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 valor difiere}}\n* {{{$count} valores difieren}}",
      sourceHash: "9545923ad649e295ce8172b2f7b4c3005c694b67c7621b0d6e5d98ec371a27b7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FixDimensions: modelEntry({
      text: "Corregir dimensiones",
      sourceHash: "5b78c55b893e28493ca5c27d51d27b4f2a58f4cb55d035cdf8028d64f042467e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FixVendors: modelEntry({
      text: "Corregir proveedores",
      sourceHash: "5a0d8a631328f3d1d60155596e9352da19b7538d7e42aa3b6b60ab4916f29df2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    EditorTitle: modelEntry({
      text: "{$field}, fila {$place}",
      sourceHash: "d6d41d2c3be30c676e9c9ce9dda7ed4968e4826db20f2fff285e8693f3b5b85f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SuggestionFailed: modelEntry({
      text: "No se realizaron sugerencias.",
      sourceHash: "330cca14736cc4d3be9cbf4f15b99adcdd39749d44cec8624c4bf469de737f94",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SuggestionsRunning: modelEntry({
      text: "Ya se están preparando sugerencias para este archivo.",
      sourceHash: "697d2580c8a2be79696a6611383728c741443eafca56d879406752179b1b93a2",
      model: "anthropic/claude-fable-5.2",
      on: "2026-12-15",
      reviewed: false
    }),
    Length: modelEntry({
      text: "Longitud",
      sourceHash: "adc95605a1b30c73959fbaf21e60f9723efe855c482fa336a957924d4ea0a08b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Width: modelEntry({
      text: "Ancho",
      sourceHash: "3019947b6daf18b0534a15d8c7ac30ab587e36cc93fb45a6e7b750348006d620",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Height: modelEntry({
      text: "Alto",
      sourceHash: "bfe2eca401797325bc268f93c7397554551de4274d5d73ed421ee36fe9cd3ae0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SaveDimensions: modelEntry({
      text: "Guardar dimensiones",
      sourceHash: "283f8a35c09d5307211a52448e284ff4935c378488f68586e271b7a26b01c21b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RemoveDimensions: modelEntry({
      text: "Eliminar dimensiones",
      sourceHash: "e8c6b9ccf3fa99b413386d1d50f2aef1ecf73805df56f3fef753e49e0cd24af3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SaveVendors: modelEntry({
      text: "Guardar proveedores",
      sourceHash: "497a0a5756194b2f373132e702e10e2d70d287a68381d6f464e70cc93cc7a178",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RemoveVendors: modelEntry({
      text: "Eliminar proveedores",
      sourceHash: "0c3266294e4000de6120234ab02740882fc8fc4c3edc138f301b6c9aeeff3563",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PreferredVendor: modelEntry({
      text: "Proveedor preferido",
      sourceHash: "662980b88b0dab4e6490648b57904cbabc243dc6c1e1acac08acd31e51ea7379",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Preferred: modelEntry({
      text: "Preferido",
      sourceHash: "3c757ae9dda952a7bd0ba976b528c2608040457a5ae4fd8d79fc090ea456736b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    VendorNumber: modelEntry({
      text: "Proveedor {$number}",
      sourceHash: "17ddddbd166e448af4e3f8d36422cf5bf57fc233aa292cd860979cf7997ecec2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    VendorSku: modelEntry({
      text: "SKU del proveedor",
      sourceHash: "93d777d41ba97871c407ae3412bb0b8b17179d008a525385a48d503992e23b0d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LeadTime: modelEntry({
      text: "Tiempo de entrega (días)",
      sourceHash: "e654c926e10dd296456d1594ee123162146a49967716fbeff49ed64765e49867",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RemoveVendor: modelEntry({
      text: "Eliminar proveedor {$number}",
      sourceHash: "2366f3f5d6b33c1a83a4122f81f34e90552f81168cb833269174bbb80e51f98b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    AddVendor: modelEntry({
      text: "Añadir un proveedor",
      sourceHash: "a961e10a9da8de975e99e79f821cf97f3b9fa88a0d91bc8ebddcf0a1a89e4d29",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    NothingImported: modelEntry({
      text: "No se importó nada",
      sourceHash: "ff2b44469fb356999cfa01ba4f06fcecd365b04b89994ff7a76e167f2c0b06d2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WouldReplace: modelEntry({
      text: "La importación reemplazaría:",
      sourceHash: "8dea9516659877ee0a2c8bffbd003daf8fa6d1366867560a8e7277f671a3e030",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenLabel: modelEntry({
      text: "Decisiones que una coincidencia revirtió",
      sourceHash: "ba377e5ea4ed5b77df97542193a7e4d9faf5797edbb2d608b358900c233c67bb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchTakenTitle: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Una coincidencia revirtió decisiones}}\n* {{Las coincidencias revirtieron decisiones}}",
      sourceHash: "e14824ee50fb12f015bc95010d21c8b5f94987069dbd87a2e8d99d1955506b50",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Dismiss: modelEntry({
      text: "Descartar",
      sourceHash: "48845bff334a50a59aaecf499f28a7a24c3b4b891b8b18a9f1169ad8e8a6b261",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SaveAgain: modelEntry({
      text: "Guardar de nuevo",
      sourceHash: "27f55b968fcd83667b57567566fc6ad99cd9e1ff2909d03415bb0fa55311790f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReadingImport: modelEntry({
      text: "Leyendo la importación",
      sourceHash: "859ca822e954526f6e433386db49abf38635caa393db11cccab0322c84f71dba",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    ReadingRows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Leyendo la única fila de {$fileName}}}\n* {{Leyendo las {$count} filas de {$fileName}}}",
      sourceHash: "523538e3b613a0b1b5e18584e28d1a26bcdfbb4953f8f9361cd2c0550f1ff8c2",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-31",
      reviewed: false
    }),
    ReviewLoading: modelEntry({
      text: "La revisión, cargando",
      sourceHash: "875c0671f0ff79bdc2e1a5a788290720d64311e99b83bf471e4463b8244377dc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RowsOfFile: modelEntry({
      text: "Filas del archivo",
      sourceHash: "c1fa9e01e932c92c123d033b30088fcc7cc40f46b025d55891b8da465c92bb6b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ImportWaitsForUnsaved: modelEntry({
      text: "Una decisión que aparece encima de la revisión no está guardada. Resuélvala ahí y vuelva a pulsar Importar.",
      sourceHash: "7f4513b12a66175b83355f5c6621bf5ce41e708553f8a00353258cea2cea262f",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    ImportWaitsForSaving: modelEntry({
      text: "Todavía se está guardando una decisión. Vuelva a pulsar Importar en un momento.",
      sourceHash: "60b229633c5b93e7607258981cc195d36827a4849b312bf9b4b16f2ef79225f6",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-28",
      reviewed: false
    }),
    ImportWaitsForDevice: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Puede que 1 decisión o anulación hecha en este dispositivo todavía no esté en esta importación. Resuélvala en el espacio sin conexión y vuelva a pulsar Importar.}}\n* {{Puede que {$count} decisiones o anulaciones hechas en este dispositivo todavía no estén en esta importación. Resuélvalas en el espacio sin conexión y vuelva a pulsar Importar.}}",
      sourceHash: "e2739e84232a8c00d03e459218edb5cbe941905416257f46e90fe22455c73dc2",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-30",
      reviewed: false
    }),
    UnsavedCount: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 decisión aún no está guardada}}\n* {{{$count} decisiones aún no están guardadas}}",
      sourceHash: "98a100b49ec910beb287e92f41714aa950b7ded7dc99da58ecd479e776542581",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UnsavedNote: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{El servidor no la aceptó. Se mantiene en este navegador y se envía con su próxima decisión, o ahora mismo. Si alguien decidió otra cosa para esa fila mientras tanto, se le preguntará cuál debe prevalecer.}}\n* {{El servidor no las aceptó. Se mantienen en este navegador y se envían con su próxima decisión, o ahora mismo. Si alguien decidió otra cosa para una de esas filas mientras tanto, se le preguntará cuál debe prevalecer.}}",
      sourceHash: "a914c7c9ff3eeb9769651f99602fb732b83fbaadec10bc2ec17fb726110c40f2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CheckWarnings: modelEntry({
      text: ".input {$count :integer useGrouping=never}\n.match $count\n1 {{Revise esto antes de importar}}\n* {{Revise estas {$count} cosas antes de importar}}",
      sourceHash: "a6a277cd299c6a8cc3e01bec44c4f6930d4c2066a22de0a47b4abc8168d0247d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadFailed: modelEntry({
      text: "El archivo no se guardó.",
      sourceHash: "e2d6ad556e51a977d0f0f7f9dc0b58a9192323b375fe417c6a02fd579e78ef9b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ImportRefused: modelEntry({
      text: "Eso no funcionó.",
      sourceHash: "93a20328f104fcc5979f1523a32c40fd35e4f97a6d70ce175bcac37940762e35",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TakeBackChecking: modelEntry({
      text: "Estamos comprobando si se puede retirar esta importación.",
      sourceHash: "6edc9e406f90b33721eecd56c26364eef22f0ba44997995b34f7965fd68e28d7",
      model: "openai/gpt-6.2-sol",
      on: "2026-12-05",
      reviewed: false
    }),
    TakeBackWriting: modelEntry({
      text: "Espera a que se terminen de guardar los artículos antes de retirar esta importación.",
      sourceHash: "3cf228c8e75989ca8c627fe62c56a32f249617fdbc55ed0b2325a8b0965e95da",
      model: "openai/gpt-6.2-sol",
      on: "2026-12-05",
      reviewed: false
    }),
    TakeBackUnavailable: modelEntry({
      text: "No pudimos comprobar si se puede retirar esta importación. Vuelve a cargar la página para intentarlo de nuevo.",
      sourceHash: "cc05aed1728d8471913290c6861de2e7a481b025f1d6d66cc9f07141339aabc2",
      model: "openai/gpt-6.2-sol",
      on: "2026-12-05",
      reviewed: false
    }),
    RowsOfFileLoading: modelEntry({
      text: "Filas del archivo, cargando",
      sourceHash: "66d1517361d9bed58c921768cae8df19631205345e7d8f41050bf7b30328a644",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RowChangedAndStays: modelEntry({
      text: "La fila {$place} se modificó y permanece.",
      sourceHash: "9af8a5fab18cb50a4756685faf2c7e9d89404b987b47f62dced16cae05f20191",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RowChangedByAndStays: modelEntry({
      text: "La fila {$place} fue modificada por {$name} y permanece.",
      sourceHash: "1b1f96c799b0709576d64c72bca561286d04fee7cbc08d9d9a356d7ec8b02ae0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ProposesScored: modelEntry({
      text: "{$who} propone {$value}.",
      sourceHash: "68415689e41885e4acaf907b61860a020bbc7e8b92d5c218018c23391bb4826b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    }),
    ScoreLikelyRight: modelEntry({
      text: "{$percent}% de probabilidad de que sea correcto",
      sourceHash: "6dbda208c9d8e250d4102f74572d14de111c274838df130a8b1d3e2ec82350ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-31",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof ReviewScreen>

const fields = {
  sku: ReviewScreen.cases.FieldSku.make({}),
  name: ReviewScreen.cases.FieldName.make({}),
  description: ReviewScreen.cases.FieldDescription.make({}),
  category: ReviewScreen.cases.FieldCategory.make({}),
  uom: ReviewScreen.cases.FieldUom.make({}),
  unitCost: ReviewScreen.cases.FieldUnitCost.make({}),
  quantityOnHand: ReviewScreen.cases.FieldQuantityOnHand.make({}),
  reorderPoint: ReviewScreen.cases.FieldReorderPoint.make({}),
  isActive: ReviewScreen.cases.FieldIsActive.make({}),
  lotTracked: ReviewScreen.cases.FieldLotTracked.make({}),
  tags: ReviewScreen.cases.FieldTags.make({}),
  firstReceivedOn: ReviewScreen.cases.FieldFirstReceivedOn.make({}),
  discontinuedOn: ReviewScreen.cases.FieldDiscontinuedOn.make({}),
  dimensions: ReviewScreen.cases.FieldDimensions.make({}),
  vendors: ReviewScreen.cases.FieldVendors.make({})
} satisfies Record<Field, ReviewScreen>

/**
 * Render the field label used in the Review screen for this reader.
 *
 * @category formatting
 */
export const reviewFieldLabel = (words: WordsShape) => (field: Field) => words.say(fields[field], reviewScreen)

const kinds = {
  Missing: ReviewScreen.cases.KindMissing.make({}),
  Column: ReviewScreen.cases.KindColumn.make({}),
  Stored: ReviewScreen.cases.KindStored.make({}),
  Sku: ReviewScreen.cases.KindSku.make({}),
  Name: ReviewScreen.cases.KindName.make({}),
  Category: ReviewScreen.cases.KindCategory.make({}),
  Uom: ReviewScreen.cases.KindUom.make({}),
  Cost: ReviewScreen.cases.KindCost.make({}),
  Number: ReviewScreen.cases.KindNumber.make({}),
  Dimensions: ReviewScreen.cases.KindDimensions.make({}),
  Vendors: ReviewScreen.cases.KindVendors.make({}),
  Boolean: ReviewScreen.cases.KindBoolean.make({}),
  Date: ReviewScreen.cases.KindDate.make({}),
  Discontinued: ReviewScreen.cases.KindDiscontinued.make({}),
  Tags: ReviewScreen.cases.KindTags.make({}),
  Spaces: ReviewScreen.cases.KindSpaces.make({}),
  Changed: ReviewScreen.cases.KindChanged.make({}),
  Clash: ReviewScreen.cases.KindClash.make({}),
  Duplicate: ReviewScreen.cases.KindDuplicate.make({})
} satisfies Record<ProblemKindId, ReviewScreen>

/**
 * Render the name of a review problem kind for this reader.
 *
 * @category formatting
 */
export const reviewKindLabel = (words: WordsShape) => (kind: ProblemKindId) => words.say(kinds[kind], reviewScreen)
