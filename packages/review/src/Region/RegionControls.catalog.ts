/**
 * Messages on the review region's controls and summary.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import { modelEntry } from "@beep/locale/Entry"

import { $I } from "../internal/identity.ts"

/**
 * The messages and parameters used by review-region controls.
 *
 * @see {@link RegionControl.Encoded} for the cases tagged `MatchToImport` and `NotReady` among others
 * @category models
 */
export const RegionControl = S.TaggedUnion({
  MatchToImport: { field: S.String },
  NotReady: { noun: S.String },
  ImportItems: { items: S.String },
  AllReady: { count: S.String, ready: S.String },
  Held: { count: S.String, tally: S.String },
  Confirm: { items: S.String, tally: S.String },
  CountNoun: { count: S.Natural, one: S.String, many: S.String },
  MatchCount: { count: S.Natural },
  FlagHint: { count: S.Natural },
  FlagExplain: { count: S.Natural },
  Problems: {},
  Done: { label: S.String },
  Left: { label: S.String, count: S.Natural },
  MaxCell: { count: S.Natural },
  SaveCell: {},
  Use: { value: S.String },
  UseHere: { value: S.String },
  UseAll: { value: S.String, count: S.Natural },
  UseFor: { value: S.String, count: S.Natural },
  UndoFix: {},
  Reject: {},
  WhyValue: { value: S.String },
  Unset: {},
  EmptyCell: {},
  KeepRow: { name: S.String },
  RowName: { name: S.String },
  OtherAnswers: {},
  MoreAnswers: {},
  LeaveOut: { count: S.Natural },
  ChangedBy: { name: S.String },
  SafeFixes: { count: S.Natural },
  UndoFixes: { count: S.Natural },
  Empty: {},
  EmptyNote: {},
  Decided: {},
  Next: {},
  Undo: {},
  Redo: {},
  ActionAccepted: { count: S.Natural },
  ActionKept: { count: S.Natural },
  ActionSet: { count: S.Natural, value: S.String },
  ActionLeftOut: { count: S.Natural },
  ActionPutBack: {},
  ActionStaysOut: { name: S.String, reason: S.String },
  ActionChanged: {},
  ActionFixUndone: {},
  ActionProposalRejected: {},
  ActionFixesUndone: { count: S.Natural },
  ActionUndone: { step: S.String },
  ActionRedone: { step: S.String },
  CannotUndo: {},
  CannotRedo: {},
  Matched: {},
  MatchedHint: {},
  Height: {},
  Compact: {},
  Comfortable: {},
  WhyQuestion: {},
  Becomes: {},
  DifferentValues: {},
  OrChoice: { left: S.String, right: S.String },
  FixedRule: {},
  LanguageModel: {},
  Suggested: {},
  Guess: {},
  WhyChange: {},
  ProposalBasis: {},
  Why: {},
  NoneFlagged: {},
  Activity: {},
  ActivityHint: {},
  Search: {},
  Keep: {},
  All: { count: S.Natural },
  ShowFilter: { name: S.String, count: S.Natural },
  ShowMore: { count: S.Natural },
  NoRows: { noun: S.String },
  NoneUnder: { label: S.String },
  SearchFor: { noun: S.String },
  UndoStep: { step: S.String },
  RedoStep: { step: S.String },
  Remaining: { count: S.Natural },
  Download: { count: S.Natural },
  AutoFixed: { count: S.Natural },
  Rows: { count: S.Natural },
  Importing: { count: S.Natural },
  ImportSkip: { count: S.Natural, skipped: S.Natural },
  ReadyTotal: { count: S.Natural, totals: S.String },
  MatchHint: { count: S.Natural },
  ShowRows: {},
  Columns: {},
  ViewColumns: {},
  View: {},
  SearchColumns: {},
  NoColumns: {},
  Ascending: {},
  Descending: {},
  Hide: {},
  FacetFilter: { field: S.String },
  FacetSelected: { count: S.Natural },
  NoFilterResults: {},
  ClearFilters: {},
  HeightCompact: {},
  HeightComfortable: {},
  DownloadEmpty: {},
  Downloading: {},
  DownloadReloadTitle: {},
  DownloadReload: {},
  DownloadFailureTitle: {},
  DownloadCheckBeforeRetry: {},
  ReloadButton: {},
  UseSuggested: { value: S.String },
  EverythingImported: {},
  ReviewFailed: {},
  Retry: {},
  DecisionKeys: {},
  UndoShortcut: { step: S.String, keys: S.String },
  RedoShortcut: { step: S.String, keys: S.String },
  Row: {},
  Status: {},
  Resolve: {},
  Reason: {},
  FileColumnFor: { field: S.String },
  MatchColumn: { field: S.String },
  PreviousProblems: {},
  MoreProblems: {},
  Close: {},
  Steps: {},
  Allowed: {},
  ActivityAbout: {},
  Read: {},
  ChooseFor: { name: S.String },
  ChooseRows: { count: S.Natural },
  ChooseTicked: { count: S.Natural },
  GroupAccept: { count: S.Natural },
  InThisFix: { name: S.String },
  FieldForName: { field: S.String, name: S.String },
  TypeToImport: { field: S.String, name: S.String },
  TypeForName: { field: S.String, name: S.String },
  WhyProposed: { value: S.String, name: S.String },
  WhyProposedFor: { name: S.String },
  WhyFixed: { field: S.String, name: S.String },
  CompareRows: { first: S.String, second: S.String },
  CompareRowsAbout: {},
  SeeRow: { name: S.String },
  RowReference: { name: S.String },
  CompareWith: { name: S.String },
  ChoicesFor: { name: S.String },
  ForName: { name: S.String },
  ShowFields: { fields: S.String, row: S.String },
  HideFields: { fields: S.String, row: S.String },
  OtherAnswersFor: { row: S.String },
  OtherAnswersAbout: { row: S.String, name: S.String },
  PreviousDecision: {},
  SkipDecision: {},
  DecisionsMade: {},
  PutBack: {},
  LeaveRowOut: {},
  LeftOutByPerson: {},
  LeftOutForKept: { name: S.String },
  Was: {},
  Now: {},
  OtherField: { field: S.String },
  TypeForGroup: { field: S.String },
  OtherGroupAnswers: { rows: S.String },
  TypeOrLeaveGroup: { field: S.String },
  InForce: { rows: S.String },
  GroupWaiting: { rows: S.String },
  AcceptedSummary: {},
  KeptSummary: {},
  EditedSummary: {},
  AutoSummary: {},
  PlainSummary: {},
  DecisionsProgress: { at: S.Natural, total: S.Natural },
  AlsoRow: { row: S.String, name: S.String },
  SetField: { field: S.String },
  SettleRows: { rows: S.String },
  GroupFieldTitle: { field: S.String, rows: S.String },
  SpacesTrimmed: { value: S.String },
  WasEmpty: {},
  SpacesProposed: {},
  EmptyProposed: {},
  EmptyValue: {},
  GroupButtonTicked: { action: S.String, count: S.Natural },
  GroupButtonAll: { action: S.String, count: S.Natural },
  Accept: {},
  AcceptedValue: {},
  ProposedValue: {},
  ReadByRule: {},
  SuggestedByModel: {},
  ModelSourceTip: {},
  ValueForName: { value: S.String, name: S.String },
  FixedForName: { field: S.String, name: S.String },
  ReviewIndividually: { count: S.Natural }
}).pipe($I.annotate("RegionControl", { description: "The messages and parameters used by review-region controls." }))
export type RegionControl = typeof RegionControl.Type
export declare namespace RegionControl {
  /**
   * A review-region control message tag and its parameters before decoding.
   *
   * @see {@link RegionControl} for the schema that checks the cases tagged `MatchToImport` and `NotReady` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "MatchToImport"; readonly field: string }
    | { readonly _tag: "NotReady"; readonly noun: string }
    | { readonly _tag: "ImportItems"; readonly items: string }
    | { readonly _tag: "AllReady"; readonly count: string; readonly ready: string }
    | { readonly _tag: "Held"; readonly count: string; readonly tally: string }
    | { readonly _tag: "Confirm"; readonly items: string; readonly tally: string }
    | { readonly _tag: "CountNoun"; readonly count: number; readonly one: string; readonly many: string }
    | { readonly _tag: "MatchCount"; readonly count: number }
    | { readonly _tag: "FlagHint"; readonly count: number }
    | { readonly _tag: "FlagExplain"; readonly count: number }
    | { readonly _tag: "Problems" }
    | { readonly _tag: "Done"; readonly label: string }
    | { readonly _tag: "Left"; readonly label: string; readonly count: number }
    | { readonly _tag: "MaxCell"; readonly count: number }
    | { readonly _tag: "SaveCell" }
    | { readonly _tag: "Use"; readonly value: string }
    | { readonly _tag: "UseHere"; readonly value: string }
    | { readonly _tag: "UseAll"; readonly value: string; readonly count: number }
    | { readonly _tag: "UseFor"; readonly value: string; readonly count: number }
    | { readonly _tag: "UndoFix" }
    | { readonly _tag: "Reject" }
    | { readonly _tag: "WhyValue"; readonly value: string }
    | { readonly _tag: "Unset" }
    | { readonly _tag: "EmptyCell" }
    | { readonly _tag: "KeepRow"; readonly name: string }
    | { readonly _tag: "RowName"; readonly name: string }
    | { readonly _tag: "OtherAnswers" }
    | { readonly _tag: "MoreAnswers" }
    | { readonly _tag: "LeaveOut"; readonly count: number }
    | { readonly _tag: "ChangedBy"; readonly name: string }
    | { readonly _tag: "SafeFixes"; readonly count: number }
    | { readonly _tag: "UndoFixes"; readonly count: number }
    | { readonly _tag: "Empty" }
    | { readonly _tag: "EmptyNote" }
    | { readonly _tag: "Decided" }
    | { readonly _tag: "Next" }
    | { readonly _tag: "Undo" }
    | { readonly _tag: "Redo" }
    | { readonly _tag: "ActionAccepted"; readonly count: number }
    | { readonly _tag: "ActionKept"; readonly count: number }
    | { readonly _tag: "ActionSet"; readonly count: number; readonly value: string }
    | { readonly _tag: "ActionLeftOut"; readonly count: number }
    | { readonly _tag: "ActionPutBack" }
    | { readonly _tag: "ActionStaysOut"; readonly name: string; readonly reason: string }
    | { readonly _tag: "ActionChanged" }
    | { readonly _tag: "ActionFixUndone" }
    | { readonly _tag: "ActionProposalRejected" }
    | { readonly _tag: "ActionFixesUndone"; readonly count: number }
    | { readonly _tag: "ActionUndone"; readonly step: string }
    | { readonly _tag: "ActionRedone"; readonly step: string }
    | { readonly _tag: "CannotUndo" }
    | { readonly _tag: "CannotRedo" }
    | { readonly _tag: "Matched" }
    | { readonly _tag: "MatchedHint" }
    | { readonly _tag: "Height" }
    | { readonly _tag: "Compact" }
    | { readonly _tag: "Comfortable" }
    | { readonly _tag: "WhyQuestion" }
    | { readonly _tag: "Becomes" }
    | { readonly _tag: "DifferentValues" }
    | { readonly _tag: "OrChoice"; readonly left: string; readonly right: string }
    | { readonly _tag: "FixedRule" }
    | { readonly _tag: "LanguageModel" }
    | { readonly _tag: "Suggested" }
    | { readonly _tag: "Guess" }
    | { readonly _tag: "WhyChange" }
    | { readonly _tag: "ProposalBasis" }
    | { readonly _tag: "Why" }
    | { readonly _tag: "NoneFlagged" }
    | { readonly _tag: "Activity" }
    | { readonly _tag: "ActivityHint" }
    | { readonly _tag: "Search" }
    | { readonly _tag: "Keep" }
    | { readonly _tag: "All"; readonly count: number }
    | { readonly _tag: "ShowFilter"; readonly name: string; readonly count: number }
    | { readonly _tag: "ShowMore"; readonly count: number }
    | { readonly _tag: "NoRows"; readonly noun: string }
    | { readonly _tag: "NoneUnder"; readonly label: string }
    | { readonly _tag: "SearchFor"; readonly noun: string }
    | { readonly _tag: "UndoStep"; readonly step: string }
    | { readonly _tag: "RedoStep"; readonly step: string }
    | { readonly _tag: "Remaining"; readonly count: number }
    | { readonly _tag: "Download"; readonly count: number }
    | { readonly _tag: "AutoFixed"; readonly count: number }
    | { readonly _tag: "Rows"; readonly count: number }
    | { readonly _tag: "Importing"; readonly count: number }
    | { readonly _tag: "ImportSkip"; readonly count: number; readonly skipped: number }
    | { readonly _tag: "ReadyTotal"; readonly count: number; readonly totals: string }
    | { readonly _tag: "MatchHint"; readonly count: number }
    | { readonly _tag: "ShowRows" }
    | { readonly _tag: "Columns" }
    | { readonly _tag: "ViewColumns" }
    | { readonly _tag: "View" }
    | { readonly _tag: "SearchColumns" }
    | { readonly _tag: "NoColumns" }
    | { readonly _tag: "Ascending" }
    | { readonly _tag: "Descending" }
    | { readonly _tag: "Hide" }
    | { readonly _tag: "FacetFilter"; readonly field: string }
    | { readonly _tag: "FacetSelected"; readonly count: number }
    | { readonly _tag: "NoFilterResults" }
    | { readonly _tag: "ClearFilters" }
    | { readonly _tag: "HeightCompact" }
    | { readonly _tag: "HeightComfortable" }
    | { readonly _tag: "DownloadEmpty" }
    | { readonly _tag: "Downloading" }
    | { readonly _tag: "DownloadReloadTitle" }
    | { readonly _tag: "DownloadReload" }
    | { readonly _tag: "DownloadFailureTitle" }
    | { readonly _tag: "DownloadCheckBeforeRetry" }
    | { readonly _tag: "ReloadButton" }
    | { readonly _tag: "UseSuggested"; readonly value: string }
    | { readonly _tag: "EverythingImported" }
    | { readonly _tag: "ReviewFailed" }
    | { readonly _tag: "Retry" }
    | { readonly _tag: "DecisionKeys" }
    | { readonly _tag: "UndoShortcut"; readonly step: string; readonly keys: string }
    | { readonly _tag: "RedoShortcut"; readonly step: string; readonly keys: string }
    | { readonly _tag: "Row" }
    | { readonly _tag: "Status" }
    | { readonly _tag: "Resolve" }
    | { readonly _tag: "Reason" }
    | { readonly _tag: "FileColumnFor"; readonly field: string }
    | { readonly _tag: "MatchColumn"; readonly field: string }
    | { readonly _tag: "PreviousProblems" }
    | { readonly _tag: "MoreProblems" }
    | { readonly _tag: "Close" }
    | { readonly _tag: "Steps" }
    | { readonly _tag: "Allowed" }
    | { readonly _tag: "ActivityAbout" }
    | { readonly _tag: "Read" }
    | { readonly _tag: "ChooseFor"; readonly name: string }
    | { readonly _tag: "ChooseRows"; readonly count: number }
    | { readonly _tag: "ChooseTicked"; readonly count: number }
    | { readonly _tag: "GroupAccept"; readonly count: number }
    | { readonly _tag: "InThisFix"; readonly name: string }
    | { readonly _tag: "FieldForName"; readonly field: string; readonly name: string }
    | { readonly _tag: "TypeToImport"; readonly field: string; readonly name: string }
    | { readonly _tag: "TypeForName"; readonly field: string; readonly name: string }
    | { readonly _tag: "WhyProposed"; readonly value: string; readonly name: string }
    | { readonly _tag: "WhyProposedFor"; readonly name: string }
    | { readonly _tag: "WhyFixed"; readonly field: string; readonly name: string }
    | { readonly _tag: "CompareRows"; readonly first: string; readonly second: string }
    | { readonly _tag: "CompareRowsAbout" }
    | { readonly _tag: "SeeRow"; readonly name: string }
    | { readonly _tag: "RowReference"; readonly name: string }
    | { readonly _tag: "CompareWith"; readonly name: string }
    | { readonly _tag: "ChoicesFor"; readonly name: string }
    | { readonly _tag: "ForName"; readonly name: string }
    | { readonly _tag: "ShowFields"; readonly fields: string; readonly row: string }
    | { readonly _tag: "HideFields"; readonly fields: string; readonly row: string }
    | { readonly _tag: "OtherAnswersFor"; readonly row: string }
    | { readonly _tag: "OtherAnswersAbout"; readonly row: string; readonly name: string }
    | { readonly _tag: "PreviousDecision" }
    | { readonly _tag: "SkipDecision" }
    | { readonly _tag: "DecisionsMade" }
    | { readonly _tag: "PutBack" }
    | { readonly _tag: "LeaveRowOut" }
    | { readonly _tag: "LeftOutByPerson" }
    | { readonly _tag: "LeftOutForKept"; readonly name: string }
    | { readonly _tag: "Was" }
    | { readonly _tag: "Now" }
    | { readonly _tag: "OtherField"; readonly field: string }
    | { readonly _tag: "TypeForGroup"; readonly field: string }
    | { readonly _tag: "OtherGroupAnswers"; readonly rows: string }
    | { readonly _tag: "TypeOrLeaveGroup"; readonly field: string }
    | { readonly _tag: "InForce"; readonly rows: string }
    | { readonly _tag: "GroupWaiting"; readonly rows: string }
    | { readonly _tag: "AcceptedSummary" }
    | { readonly _tag: "KeptSummary" }
    | { readonly _tag: "EditedSummary" }
    | { readonly _tag: "AutoSummary" }
    | { readonly _tag: "PlainSummary" }
    | { readonly _tag: "DecisionsProgress"; readonly at: number; readonly total: number }
    | { readonly _tag: "AlsoRow"; readonly row: string; readonly name: string }
    | { readonly _tag: "SetField"; readonly field: string }
    | { readonly _tag: "SettleRows"; readonly rows: string }
    | { readonly _tag: "GroupFieldTitle"; readonly field: string; readonly rows: string }
    | { readonly _tag: "SpacesTrimmed"; readonly value: string }
    | { readonly _tag: "WasEmpty" }
    | { readonly _tag: "SpacesProposed" }
    | { readonly _tag: "EmptyProposed" }
    | { readonly _tag: "EmptyValue" }
    | { readonly _tag: "GroupButtonTicked"; readonly action: string; readonly count: number }
    | { readonly _tag: "GroupButtonAll"; readonly action: string; readonly count: number }
    | { readonly _tag: "Accept" }
    | { readonly _tag: "AcceptedValue" }
    | { readonly _tag: "ProposedValue" }
    | { readonly _tag: "ReadByRule" }
    | { readonly _tag: "SuggestedByModel" }
    | { readonly _tag: "ModelSourceTip" }
    | { readonly _tag: "ValueForName"; readonly value: string; readonly name: string }
    | { readonly _tag: "FixedForName"; readonly field: string; readonly name: string }
    | { readonly _tag: "ReviewIndividually"; readonly count: number }
}

/**
 * Catalog entries for review-region actions, group labels and explanations.
 *
 * @category constants
 */
export const regionControls = {
  cases: RegionControl,
  en: {
    MatchToImport: "Match {$field} to import",
    NotReady: "No {$noun} ready yet",
    ImportItems: "Import {$items}",
    AllReady: "All {$count} {$ready}",
    Held: "{$count} won't be imported: {$tally}",
    Confirm: "{$items} won't be imported ({$tally}). Your file is not changed.",
    CountNoun: ".input {$count :integer}\n.match $count\n1 {{1 {$one}}}\n* {{{$count} {$many}}}",
    MatchCount:
      ".input {$count :integer}\n.match $count\n1 {{Matched columns: 1 column to match}}\n* {{Matched columns: {$count} columns to match}}",
    FlagHint:
      ".input {$count :integer}\n.match $count\n1 {{Why flagged: every reason for the 1 flagged row on screen}}\n* {{Why flagged: every reason for the {$count} flagged rows on screen}}",
    FlagExplain:
      ".input {$count :integer}\n.match $count\n1 {{The 1 flagged row on screen, each with every reason. Narrow the view or search to ask about fewer.}}\n* {{The {$count} flagged rows on screen, each with every reason. Narrow the view or search to ask about fewer.}}",
    Problems: "Problems to settle",
    Done: "{$label}: done",
    Left: "{$label}: {$count} left",
    MaxCell: "A cell holds at most {$count} characters.",
    SaveCell: "Save",
    Use: "Use {$value}",
    UseHere: "Use {$value} here",
    UseAll: "Use {$value} for all {$count}",
    UseFor: "Use {$value} for {$count}",
    UndoFix: "Undo this fix",
    Reject: "Reject this proposal",
    WhyValue: "Why {$value}?",
    Unset: "Not set",
    EmptyCell: "Empty",
    KeepRow: "Keep row {$name}",
    RowName: "Row {$name}",
    OtherAnswers: "Other answers",
    MoreAnswers: "More answers",
    LeaveOut: "Leave out {$count}",
    ChangedBy: "Changed by {$name}",
    SafeFixes: ".input {$count :integer}\n.match $count\n1 {{Accept 1 safe fix}}\n* {{Accept {$count} safe fixes}}",
    UndoFixes: ".input {$count :integer}\n.match $count\n1 {{Undo 1 fix}}\n* {{Undo {$count} fixes}}",
    Empty: "No rows in this file",
    EmptyNote: "The file has a header and nothing under it.",
    Decided: "Nothing left to decide.",
    Next: "Next problem",
    Undo: "Undo",
    Redo: "Redo",
    ActionAccepted: ".input {$count :integer}\n.match $count\n1 {{1 fix accepted}}\n* {{{$count} fixes accepted}}",
    ActionKept:
      ".input {$count :integer}\n.match $count\n0 {{Row kept}}\n1 {{Row kept, 1 other row left out}}\n* {{Row kept, {$count} other rows left out}}",
    ActionSet:
      ".input {$count :integer}\n.match $count\n1 {{1 row set to {$value}}}\n* {{{$count} rows set to {$value}}}",
    ActionLeftOut: ".input {$count :integer}\n.match $count\n1 {{1 row left out}}\n* {{{$count} rows left out}}",
    ActionPutBack: "Row put back",
    ActionStaysOut: "Row {$name} stays out. {$reason}",
    ActionChanged: "Value changed",
    ActionFixUndone: "Fix undone",
    ActionProposalRejected: "Proposal rejected",
    ActionFixesUndone: ".input {$count :integer}\n.match $count\n1 {{1 fix undone}}\n* {{{$count} fixes undone}}",
    ActionUndone: "Undone: {$step}",
    ActionRedone: "Redone: {$step}",
    CannotUndo: "Nothing to undo",
    CannotRedo: "Nothing to redo",
    Matched: "Matched columns",
    MatchedHint: "Which file column fills each field",
    Height: "Row height",
    Compact: "Compact",
    Comfortable: "Comfortable",
    WhyQuestion: "Why?",
    Becomes: "becomes",
    DifferentValues: "each row its own value, shown below",
    OrChoice: "{$left} or {$right}",
    FixedRule: "Rule",
    LanguageModel: "Model",
    Suggested: "Suggested",
    Guess: "Guess",
    WhyChange: "Why this change?",
    ProposalBasis: "What the proposal is based on",
    Why: "Why flagged?",
    NoneFlagged: "No row on screen is flagged. Choose another view, or clear the search.",
    Activity: "Activity",
    ActivityHint: "Activity: what the review did before you saw it",
    Search: "Search",
    Keep: "Keep reviewing",
    All: "Show all {$count}",
    ShowFilter: "Show {$name} {$count}",
    ShowMore: "Show {$count} more",
    NoRows: "No {$noun} here.",
    NoneUnder: "Nothing left under {$label}.",
    SearchFor: "Search {$noun}",
    UndoStep: "Undo: {$step}",
    RedoStep: "Redo: {$step}",
    Remaining: ".input {$count :integer}\n.match $count\n1 {{1 row to decide}}\n* {{{$count} rows to decide}}",
    Download:
      ".input {$count :integer}\n.match $count\n1 {{Download the 1 row not imported (CSV)}}\n* {{Download the {$count} rows not imported (CSV)}}",
    AutoFixed: "{$count} auto-fixed",
    Rows: ".input {$count :integer}\n.match $count\n1 {{1 row}}\n* {{{$count} rows}}",
    Importing: "Importing {$count}",
    ImportSkip: "Import {$count}, skip {$skipped}",
    ReadyTotal: "{$count} to import: {$totals}",
    MatchHint: "{$count} to match: open the matched columns",
    ShowRows: "Show",
    Columns: "Columns",
    ViewColumns: "View columns",
    View: "View",
    SearchColumns: "Search columns...",
    NoColumns: "No columns found.",
    Ascending: "Asc",
    Descending: "Desc",
    Hide: "Hide",
    FacetFilter: "{$field} filter",
    FacetSelected: "{$count :integer} selected",
    NoFilterResults: "No results found.",
    ClearFilters: "Clear filters",
    HeightCompact: "Row height: compact",
    HeightComfortable: "Row height: comfortable",
    DownloadEmpty: "Download the rows not imported",
    Downloading: "Preparing the CSV…",
    DownloadReloadTitle: "A newer version is out",
    DownloadReload: "Reload to carry on.",
    DownloadFailureTitle: "Something went wrong on our side",
    DownloadCheckBeforeRetry:
      "It may not have gone through. Reload the page to see what is stored before trying again.",
    ReloadButton: "Reload",
    UseSuggested: "Use {$value} (suggested)",
    EverythingImported: "Every row will be imported",
    ReviewFailed: "The review could not be prepared",
    Retry: "Try again",
    DecisionKeys: "J goes to the next row that needs a decision, K to the one before",
    UndoShortcut: "Undo: {$step} ({$keys})",
    RedoShortcut: "Redo: {$step} ({$keys})",
    Row: "Row",
    Status: "Status",
    Resolve: "Resolve",
    Reason: "Reason",
    FileColumnFor: "File column for {$field}",
    MatchColumn: "Match {$field}",
    PreviousProblems: "Earlier problems",
    MoreProblems: "More problems",
    Close: "Close",
    Steps: "Steps",
    Allowed: "Allowed to",
    ActivityAbout: "What the review did before you saw it",
    Read: "Read",
    ChooseFor: "Choose for {$name}",
    ChooseRows: ".input {$count :integer}\n.match $count\n1 {{Choose for the row}}\n* {{Choose for all {$count} rows}}",
    ChooseTicked:
      ".input {$count :integer}\n.match $count\n1 {{Choose for the ticked row}}\n* {{Choose for the {$count} ticked rows}}",
    GroupAccept: "Accept for {$count :integer}",
    InThisFix: "In this fix: {$name}",
    FieldForName: "{$field} for {$name}",
    TypeToImport: "Type the {$field} so {$name} can be imported",
    TypeForName: "Type the {$field} for {$name}",
    WhyProposed: "Why {$value} is proposed for {$name}",
    WhyProposedFor: "Why it is proposed for {$name}",
    WhyFixed: "Why {$field} was fixed for {$name}",
    CompareRows: "Rows {$first} and {$second}",
    CompareRowsAbout: "The two rows side by side, where they differ",
    SeeRow: "see row {$name}",
    RowReference: "row {$name}",
    CompareWith: "compare with {$name}",
    ChoicesFor: "The choices for {$name}; none is chosen for you",
    ForName: "for {$name}",
    ShowFields: "Show {$fields} for row {$row}",
    HideFields: "Hide {$fields} for row {$row}",
    OtherAnswersFor: "Other answers for row {$row}",
    OtherAnswersAbout: "Type a value, leave row {$row} out, or the page's own answer for {$name}",
    PreviousDecision: "Previous decision",
    SkipDecision: "Skip to the next decision",
    DecisionsMade: "Decisions made",
    PutBack: "Put back",
    LeaveRowOut: "Leave out",
    LeftOutByPerson: "You left this row out.",
    LeftOutForKept: "Row {$name} was kept, so this row is left out.",
    Was: "was",
    Now: "now",
    OtherField: "Other {$field}",
    TypeForGroup: "Type the {$field} these rows should have",
    OtherGroupAnswers: "Other answers for {$rows}",
    TypeOrLeaveGroup: "Type the {$field} these rows should have, or leave them out",
    InForce: "In force on {$rows}. Undo it here, or on one row from its own Why?",
    GroupWaiting: "Nothing changes on {$rows} until you choose.",
    AcceptedSummary: "With a fix you accepted",
    KeptSummary: "Kept over a row with the same key",
    EditedSummary: "With a value you typed or chose",
    AutoSummary: "Fixed by a rule",
    PlainSummary: "Unchanged from the file",
    DecisionsProgress: "Decision {$at :integer} of {$total :integer}",
    AlsoRow: "also row {$row}, {$name}",
    SetField: "Set {$field}",
    SettleRows: "{$rows} to settle one at a time",
    GroupFieldTitle: "{$field} for {$rows}",
    SpacesTrimmed: "Was {$value}: the spaces around it are removed",
    WasEmpty: "Was empty",
    SpacesProposed: "spaces removed, proposed",
    EmptyProposed: "was empty, proposed",
    EmptyValue: "empty",
    GroupButtonTicked: "{$action} for the {$count :integer} ticked",
    GroupButtonAll: "{$action} for all {$count :integer}",
    Accept: "Accept",
    AcceptedValue: "accepted",
    ProposedValue: "proposed",
    ReadByRule: "read by a rule",
    SuggestedByModel: "suggested by the model",
    ModelSourceTip: "Suggested by the model, not by a fixed rule",
    ValueForName: "{$value} for {$name}",
    FixedForName: "{$field} was fixed for {$name}",
    ReviewIndividually: "Review {$count :integer} one by one"
  },
  es: {
    MatchToImport: modelEntry({
      text: "Asociar {$field} con la importación",
      sourceHash: "eed3cc474f67765b1798e3a19f1562d2b1bf59318c76f66d24ddca1ea4b0c9e9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NotReady: modelEntry({
      text: "Aún no hay {$noun} listos",
      sourceHash: "34bdc6e0fd9b4f225cabb9732ee4c3be2b12c99ea5e1cbe26b278a8101c66ee6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ImportItems: modelEntry({
      text: "Importar {$items}",
      sourceHash: "ae176c35b1611ae6d8c7ec1b692d0e52eeec677b0fc0294a946a13ede92ddca4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AllReady: modelEntry({
      text: "Todos los {$count} {$ready}",
      sourceHash: "97df5f9c8b94df07fc1e1af1941b8e5010ea6ec0613df42a21f4fc14fbe625ae",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Held: modelEntry({
      text: "No se importarán {$count}: {$tally}",
      sourceHash: "ef74c0f02e412ef2bfe6b84ccc44d93f855ea8dc2367f3c8c68064028949488c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Confirm: modelEntry({
      text: "{$items} no se importarán ({$tally}). Tu archivo no se modifica.",
      sourceHash: "fa8852d0590ea92852c225c9f792023c459eb845261c64c33ee13581c3c5eb91",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CountNoun: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 {$one}}}\n* {{{$count} {$many}}}",
      sourceHash: "c80a260d3e52ca330ecf306bf80d5ea95736fdf98810e8853cb1729e94d0759c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchCount: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Columnas emparejadas: 1 columna por emparejar}}\n* {{Columnas emparejadas: {$count} columnas por emparejar}}",
      sourceHash: "718e932de78774e59f66262f5d73a47fff9d6db9baa28c1652c5f100486907bf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FlagHint: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Por qué se marcó: todos los motivos de la 1 fila marcada en pantalla}}\n* {{Por qué se marcó: todos los motivos de las {$count} filas marcadas en pantalla}}",
      sourceHash: "9d277d2fef2df0df67c3ba910712f201deffef65b97ba8c50dadef2e4c0981fa",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FlagExplain: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{La 1 fila marcada en pantalla, con todos sus motivos. Reduce la vista o la búsqueda para preguntar por menos.}}\n* {{Las {$count} filas marcadas en pantalla, con todos sus motivos. Reduce la vista o la búsqueda para preguntar por menos.}}",
      sourceHash: "3861ce23d6d6659179a4d3ef5687955c8b01282a166f536753a48c905c1d6aaf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Problems: modelEntry({
      text: "Problemas por resolver",
      sourceHash: "16b31b3bc66266aa5cd10979525313b624f9bae4ef04eb24199951ce1c26609f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Done: modelEntry({
      text: "{$label}: hecho",
      sourceHash: "3e02d33b2f761d1cc4362369b3798849d283c2a2cac2a2ac2e476f44f0bcbb44",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Left: modelEntry({
      text: "{$label}: quedan {$count}",
      sourceHash: "8e41537d1e0daeeff154f4acc66720caa408f66716dc8d2a40889f181a3dd92f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MaxCell: modelEntry({
      text: "Una celda admite como máximo {$count} caracteres.",
      sourceHash: "6c8ce38d34ef5204c1331dbea75f3b44ad9c68d63b0616e79b11b6b97f793f9e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SaveCell: modelEntry({
      text: "Guardar",
      sourceHash: "1509f561f2416598629b886ad7d3c05a7e221e4e0675c84bbff4ee6d9e03913d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Use: modelEntry({
      text: "Usar {$value}",
      sourceHash: "171c8f2f1592e13e76784f8681fb6e0ec8d45f2cb428a84a4b2d8ec8faabb92f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UseHere: modelEntry({
      text: "Usar {$value} aquí",
      sourceHash: "4222b3c8c59c9174244f46dcc8f6e20d3089416625fad03c8dfa0bc1f5431bc5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UseAll: modelEntry({
      text: "Usar {$value} para los {$count}",
      sourceHash: "dd8ed1d8e25f2f1b93681f6a9ba8b3fcfac857bb68fefcc9b1c530d99edc87ea",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UseFor: modelEntry({
      text: "Usar {$value} para {$count}",
      sourceHash: "ef0afcf94e41be3f1ab2d6e73eed8853258a9b310db2d3e48035d980580904ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UndoFix: modelEntry({
      text: "Deshacer esta corrección",
      sourceHash: "b44e40cb5ca0c853c0d6846b50a59ee2e61c1326397ffb2c4c2b4a41ca2119f5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Reject: modelEntry({
      text: "Rechazar esta propuesta",
      sourceHash: "cc3fce732805010d880313f00776b3643abb46e6efb31bd971e54b05ac7637be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WhyValue: modelEntry({
      text: "¿Por qué {$value}?",
      sourceHash: "02d608018a20eff99cf78270680d587db9ff3fb2818b16956b7715e76a91d86f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Unset: modelEntry({
      text: "Sin definir",
      sourceHash: "4895f73177ab5d67c30c183a49d2477e014a2ef69b65150762d17e877f4f5b95",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    EmptyCell: modelEntry({
      text: "Vacío",
      sourceHash: "c6c094bc0054f9cbe34102ff49f86b3928b5ac09f3d2ac87e170d0500675921f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    KeepRow: modelEntry({
      text: "Mantener la fila {$name}",
      sourceHash: "a7881f21827e0d66d0aeb90c078ad2ae71f6b60dd4c756e6f9375364ff31c698",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RowName: modelEntry({
      text: "Fila {$name}",
      sourceHash: "5f00e027538f6b7d0cd0c0018949eff13b6379f924b88cb85eb594bbded70506",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OtherAnswers: modelEntry({
      text: "Otras respuestas",
      sourceHash: "99ac1b61b70e80682c287cf60f3e1688a553a34a86fa2ccb868334727f9bd9f6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    LeaveOut: modelEntry({
      text: "Excluir {$count}",
      sourceHash: "3aff0c0668688234eac84a772bc0307af9c677f2f535f8dc8bf5c66c26eff3cf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ChangedBy: modelEntry({
      text: "Modificado por {$name}",
      sourceHash: "13a1fa6c0c8068812b7dd295b5108ad41890456bfef07ddd08a0caea2f215e93",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SafeFixes: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Aceptar 1 corrección segura}}\n* {{Aceptar {$count} correcciones seguras}}",
      sourceHash: "2a2f9c8d93276140b60ca9cd007bb76d76a42cdd7142aba7211f7e185c3423f5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UndoFixes: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Deshacer 1 corrección}}\n* {{Deshacer {$count} correcciones}}",
      sourceHash: "772f8b790a0bd29957c693615a61fc9e9bacfa12d5ccef047d9c82bb1055d0ee",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Empty: modelEntry({
      text: "No hay filas en este archivo",
      sourceHash: "111cb31a3b1fdc74e37aa1f33aa80b8d669a3d88dee49e58aaf2dcdbf7234636",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    EmptyNote: modelEntry({
      text: "El archivo tiene un encabezado y nada debajo de él.",
      sourceHash: "8642c4cb3f7e61b9289765a88a7d141e70e8a210b01318e0416db366778306ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Decided: modelEntry({
      text: "No queda nada por decidir.",
      sourceHash: "ed3812fe1b24b8fbdc02a51eb4856118305c1e515682540b6c8feeea8c2337bf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Next: modelEntry({
      text: "Siguiente problema",
      sourceHash: "7863c74c7c491276a27aad900e0c761e30608b62da119caa2d4968f083d7963f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Undo: modelEntry({
      text: "Deshacer",
      sourceHash: "a8283ade31856f71220db0e6f60a257c6889dc4dad0f275f66ad44b9ed9bf8d5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Redo: modelEntry({
      text: "Rehacer",
      sourceHash: "74273989b0966e2369b6d01aadb23af4ad6a9e724643fa88f2bde99202a36708",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CannotUndo: modelEntry({
      text: "No hay nada que deshacer",
      sourceHash: "8329007820d54938fe5dbf93c1d1ca8d76cd0657ad4c882689605f572e4ae6f0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    CannotRedo: modelEntry({
      text: "No hay nada que rehacer",
      sourceHash: "4aaf2710a06093447959ebe89e9476d48ad0a7d243fbbe9977ce51c595876b55",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Matched: modelEntry({
      text: "Columnas coincidentes",
      sourceHash: "0a52f694e0fe31c60ca6468edac957e4ac9c5c88db75ffdf86a1389e2ebf6c1c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchedHint: modelEntry({
      text: "Qué columna del archivo completa cada campo",
      sourceHash: "cbc1bf141a76b5deea1c58b6d5fcdda57416a5102ed0053eb564ef11e082fc68",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Height: modelEntry({
      text: "Altura de fila",
      sourceHash: "c7b72d82a31e60affdbbbef81b6771fa4744b0f8ee7a7526e610fc494ac13e68",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Compact: modelEntry({
      text: "Compacta",
      sourceHash: "99452646e34b69704c9134a093d5ce5af823cc6d4ed3566fe8ad3ba1555057ae",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Comfortable: modelEntry({
      text: "Cómoda",
      sourceHash: "459a23a5980fd5c63646e067c0503210fff540a57e74884956c119b3d2ac5407",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Why: modelEntry({
      text: "¿Por qué marcado?",
      sourceHash: "2f0efc2b0712c1337557d5c56c8de9024b165a065ba2e0e324ab58f0b9717774",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoneFlagged: modelEntry({
      text: "Ninguna fila en pantalla está marcada. Elige otra vista o borra la búsqueda.",
      sourceHash: "56ae9322a49f25ab0c5013c8a937a5580c91bab0b29da2f6acc45bf31695777e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Activity: modelEntry({
      text: "Actividad",
      sourceHash: "38da1505ca8373288489495101b14f24ac95078f520ad64df18272aa6054f750",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ActivityHint: modelEntry({
      text: "Actividad: lo que hizo la revisión antes de que la vieras",
      sourceHash: "66c38332f4c8d23be68cfd0e681987c2ea8b0832c7ebe010c58efb122f11f153",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Search: modelEntry({
      text: "Buscar",
      sourceHash: "49c266baaaa70981ea188fa714d5c40cf13830d786a861c9943ae0d26a7f3fe9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Keep: modelEntry({
      text: "Seguir revisando",
      sourceHash: "34411a1bde474b8b970fa70e63207be862a681492556993d0fb99031dcc78b0b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    All: modelEntry({
      text: "Mostrar todos ({$count})",
      sourceHash: "e027520288330f618c4783eaba318c34a45ed9be460cf2ba7f12500110af03dc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoRows: modelEntry({
      text: "No hay {$noun} aquí.",
      sourceHash: "6ca2956cf3ade012a5e99aa9a067f76cbdd2caead9272b215498d7ccda1237e5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    NoneUnder: modelEntry({
      text: "No queda nada en {$label}.",
      sourceHash: "6d321a3a18aa8a2df9123736917c5312257a4645dcd8320bae18427144944abb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    SearchFor: modelEntry({
      text: "Buscar {$noun}",
      sourceHash: "e1fcda96becf2247814f557838bb7ad723ced7a1d5ff1414752d1e81128fc25c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    UndoStep: modelEntry({
      text: "Deshacer: {$step}",
      sourceHash: "0be1dd1482308eb13369f88089a1a967e215e34da1baa0ed6a03a8a38358bbfd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    RedoStep: modelEntry({
      text: "Rehacer: {$step}",
      sourceHash: "97a277b0894140e40dadcd4a0f9d9d085e8e4372a4ce0f7d588d47a4f3b1bff6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Remaining: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila por decidir}}\n* {{{$count} filas por decidir}}",
      sourceHash: "618c25fdc691593654b3e3639fd0f183fa5967efcbe95030d6e8041fd9a884a5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Download: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Descarga la 1 fila no importada (CSV)}}\n* {{Descarga las {$count} filas no importadas (CSV)}}",
      sourceHash: "7eb3676264f67501824f074850e288919befdfda0aedfa77403879faf4805d0e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    AutoFixed: modelEntry({
      text: "{$count} corregidas automáticamente",
      sourceHash: "595bcc4e7b165793425bd39ef406c145eade285a44b0f242cf4fb6877d9859a5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Rows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila}}\n* {{{$count} filas}}",
      sourceHash: "e0d740161e54bfffdda86c5a0d9f162b9e09387cdab6bb41058bb6c481bc8643",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Importing: modelEntry({
      text: "Importando {$count}",
      sourceHash: "229150e3eff275d1bb331fcb9035b16012fda59f4e428b1f6185691b887aa05f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ImportSkip: modelEntry({
      text: "Importar {$count}, omitir {$skipped}",
      sourceHash: "55228a7f62ecf6d7024443ddea094a1101c39bf5a877ba0e2d743bbcc4f02af5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ReadyTotal: modelEntry({
      text: "{$count} para importar: {$totals}",
      sourceHash: "7d9c86aca769b5b9738b7fd96870c78bc46067a345fc37450922a67e5dc209c7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    MatchHint: modelEntry({
      text: "{$count} para emparejar: abre las columnas emparejadas",
      sourceHash: "a245da6ca4e3d03594a044e890b8b1614f16de1836157999028400a2f8cb9b52",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WhyQuestion: modelEntry({
      text: "¿Por qué?",
      sourceHash: "5d8a995a6fa7cf7c577cc9d49ca9e00d4aee4d0bcd5e2ad5caff27e2a8097276",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Becomes: modelEntry({
      text: "pasa a ser",
      sourceHash: "d8ba69fe512e2d701d0193d75f2f1253e1871b97e316723ce98e85233654a84a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    DifferentValues: modelEntry({
      text: "cada fila tiene su propio valor, mostrado abajo",
      sourceHash: "6752fb014b78e1dcd4a4b86978820ec2dfabe3ac08c402a4b4635ce87ff472d2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    OrChoice: modelEntry({
      text: "{$left} o {$right}",
      sourceHash: "921e3849153b12da56daf7ba1f2f9c6d2d2998f146a86dd94f606912512490ce",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    FixedRule: modelEntry({
      text: "Regla",
      sourceHash: "62845f31a2fe00be3ebaaeb93f5b27af82ab81dfcbaa1871c76f596cd98cf3c9",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    LanguageModel: modelEntry({
      text: "Modelo",
      sourceHash: "5e2c614c23f02239bc03c6c04fcb681950f9e72bf8fdff6be79c79841cbb10c0",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Suggested: modelEntry({
      text: "Sugerido",
      sourceHash: "93b63bab4c3a28d73a8bb83bcdfdcc5f6ddecfc8fc702296ca159d94c5dc6e53",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Guess: modelEntry({
      text: "Suposición",
      sourceHash: "cd2e0e15503f13f09e874198ff361167f2465d79d027fcb3bcfa535629879c2a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    WhyChange: modelEntry({
      text: "¿Por qué este cambio?",
      sourceHash: "c3bfd1a70c7044484a3f91ec2e188801dabafb1edc08a933edeaa60d830f2b7b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ProposalBasis: modelEntry({
      text: "En qué se basa la propuesta",
      sourceHash: "d4e27579b3e99ffcf4d5db109270c03d0e27230e8bf58b4948635ec850ba5355",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ShowFilter: modelEntry({
      text: "Mostrar {$name} {$count}",
      sourceHash: "3e9025a4f4cb485f084b375dbe422dacd30f22fcb704e6369b11cdaf28ececde",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ShowMore: modelEntry({
      text: "Mostrar {$count} más",
      sourceHash: "b28a58fd69a1d1d90cb9fd1d294efeca3b175ee2bd68f7983232c25a22bee41b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    ShowRows: modelEntry({
      text: "Mostrar",
      sourceHash: "0df6f1cad36c49da768a6efdcc2c4be102f5729f7381cb53e4ff8061d17eaeb6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Columns: modelEntry({
      text: "Columnas",
      sourceHash: "53aade77cd69a77bbb51bf8ca4e7ea8b282db75edce8883775e47042478d35b5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ViewColumns: modelEntry({
      text: "Ver columnas",
      sourceHash: "7c1cde07befd2fe3cfb0dbca537767e329c66884e774ecd2b37918656765aee7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    View: modelEntry({
      text: "Ver",
      sourceHash: "dcc839a4015c4b7dd9db959a8f757833b8adb92462a751b973386e453c6d58a3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SearchColumns: modelEntry({
      text: "Buscar columnas...",
      sourceHash: "eca73090131aabd000da709f5357cce784f74a38169e91f7535ba00c63c7f14e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    NoColumns: modelEntry({
      text: "No se encontraron columnas.",
      sourceHash: "0f9b581ef213a46037d9787267c4bbae9606f2007353ba7815080266b5668494",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Ascending: modelEntry({
      text: "Asc",
      sourceHash: "cddeba5cfc9a05ad4415f0d25b1c9be2d44103e5b12352a2a811f0c7ebffffe7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Descending: modelEntry({
      text: "Desc",
      sourceHash: "5c4419a6999d2a7a29e0e1d00876b4c5992d56d1dbc9a03ecc515eaa554b7f04",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Hide: modelEntry({
      text: "Ocultar",
      sourceHash: "ac20a57bfde0bbc40bfe70895eb1cfacc944aaff06ca784053623c569b3e1b3d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FacetFilter: modelEntry({
      text: "Filtro de {$field}",
      sourceHash: "cdb997013631ce878ed1c53fc03b2fc553bec6255f328e9e42c00780c1e30a8d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FacetSelected: modelEntry({
      text: "{$count :integer} seleccionados",
      sourceHash: "2efd45762f77caf9e55bc19b1a21aeea7af72d63655ac8b149079b0f9cefbc76",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    NoFilterResults: modelEntry({
      text: "No se encontraron resultados.",
      sourceHash: "7ecdbfee6d1ce28548f6ca630810986ab070a0ff5a284374daeca97da83676cf",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ClearFilters: modelEntry({
      text: "Borrar filtros",
      sourceHash: "7179ea0035fca783ec62b7185659b68c75f2a7c12b909306a57183dc9b3fa44b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeightCompact: modelEntry({
      text: "Altura de fila: compacta",
      sourceHash: "8c79d2ce245650f44dea70b5c7ebe646ade7faa2963ead7a208aefb84371bae7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HeightComfortable: modelEntry({
      text: "Altura de fila: cómoda",
      sourceHash: "770ef164cf817419de5b8b689ccc456675d33d64dc4f086d6b6aa34fe49805ac",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadEmpty: modelEntry({
      text: "Descargue las filas no importadas",
      sourceHash: "3c3a2ce7e667994ddb21095ba0b6b7d5120c2487ef2c0dcb670114d7d558fa8a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    EverythingImported: modelEntry({
      text: "Se importará cada fila",
      sourceHash: "8c2e9c8c263789699fb4480a8377e12651e63b2d715ed9693037d2587e8f9a3e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReviewFailed: modelEntry({
      text: "No se pudo preparar la revisión",
      sourceHash: "5d48d893418f1a329f3284c7e1de7873538f6f1446e2528c006b34f53ee0500d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Retry: modelEntry({
      text: "Vuelva a intentarlo",
      sourceHash: "d8b8392e2c542950ca64867168e4ef87d4ad606882d5898f826b51c6d553988f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionKeys: modelEntry({
      text: "Pulse J para ir a la siguiente fila que necesita una decisión y K para ir a la anterior",
      sourceHash: "1a9694f8f9d4089f53f72c4b9b8354b244b7f32eee65d77295aef4731409b571",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UndoShortcut: modelEntry({
      text: "Deshacer: {$step} ({$keys})",
      sourceHash: "413d2df7439b2ccb0daad210018991ece86f137290806a149dd28058b5dff755",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RedoShortcut: modelEntry({
      text: "Rehacer: {$step} ({$keys})",
      sourceHash: "e9dac1cd30e9b6fe53244e6e21d5731f36ebee62eb26eabf7322e115eef331b4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Row: modelEntry({
      text: "Fila",
      sourceHash: "95110d74c4c009126c967cac38ab0454d73e337c4fdafc280c04f67e66e5fe95",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Status: modelEntry({
      text: "Estado",
      sourceHash: "920e413c7d411b61ef3e8c63b1cb6ad058d5f95f8b481dbafe60248387d8c355",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Resolve: modelEntry({
      text: "Resolver",
      sourceHash: "c8f193b315c86f3a9d5ff6c85697aa6112760966f93f92da5f7a4153f3c0bc8c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Reason: modelEntry({
      text: "Motivo",
      sourceHash: "f81ab834de5f84918dc040b884267c2b61cb1a52d46442de10e97f35a94d0500",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FileColumnFor: modelEntry({
      text: "Columna del archivo para {$field}",
      sourceHash: "fc08f8361c154ea327e457feef64fc5eccfe125e6c22bec219f0e531f32211e3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MatchColumn: modelEntry({
      text: "Coincidir {$field}",
      sourceHash: "489c348c7c7e74e8bd35596e54cba37891c64d54fd38c64b332fe54a798f697d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PreviousProblems: modelEntry({
      text: "Problemas anteriores",
      sourceHash: "b3e47a11642cd8a9db717f911bf1ee762e6ba6ccc1e5770d6ba8ae5384d5a30b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MoreProblems: modelEntry({
      text: "Más problemas",
      sourceHash: "2a93ed2ce661f5f9cff45fb5a6799374f32817ada4fcf02d48fcbe60c33e7598",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Close: modelEntry({
      text: "Cerrar",
      sourceHash: "7d9eb7acb13e24625c404401d8e88b2350e32162455885f18276cf802f7701ed",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Steps: modelEntry({
      text: "Pasos",
      sourceHash: "1de3df70ddf4faab9d799e3c45ea53c465aae9fccacd7ac77d8e85435828e6dc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Allowed: modelEntry({
      text: "Permitido a",
      sourceHash: "065a0890488856633f467d1acc09f532ee0a31ffe96c1ca5ea0c9c3cdeb9762f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActivityAbout: modelEntry({
      text: "Lo que hizo la revisión antes de que usted lo viera",
      sourceHash: "6395b437be4f64ba54c9d5f2396e0d21a6e7f4b48a0127dd28d287862063f684",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Read: modelEntry({
      text: "Leído",
      sourceHash: "9b9a8d05a7ec353bda84f9c1bb3178c299de3001b5e970508ddc889c487f92ca",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseFor: modelEntry({
      text: "Elija para {$name}",
      sourceHash: "e98b6fba974b7c5031c184350f659a57aa47064e0c698a4ecc6846386ab71277",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseRows: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Elija para la fila}}\n* {{Elija para todas las {$count} filas}}",
      sourceHash: "d8979bccb975f6de880d71407a86599e34a736b2c3352a10da4e4af1c12a30b4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChooseTicked: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{Seleccione para la fila marcada}}\n* {{Seleccione para las {$count} filas marcadas}}",
      sourceHash: "6aceeb96e2f54a8f5d2cb379519b19715798e540d76f0e9293e555cd632faad4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    GroupAccept: modelEntry({
      text: "Aceptar para {$count :integer}",
      sourceHash: "e7f2a486c0227297f0433157479f7742b770916c5e8799536d615d519bf0121a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    InThisFix: modelEntry({
      text: "En esta corrección: {$name}",
      sourceHash: "6c79e5535d5ec6f5f4676a176177067a81f4c79f51e410f9365bf55edbef16ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FieldForName: modelEntry({
      text: "{$field} para {$name}",
      sourceHash: "3af91d157fb20423fc9d34dc643b822f4087afc541a70b19d4ef923d3f69ad0d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeToImport: modelEntry({
      text: "Escriba el {$field} para que {$name} pueda importarse",
      sourceHash: "c080f222baf8cce07fd14071337565df96aa5fe7a7e9c05251457938a89cb6d3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeForName: modelEntry({
      text: "Escriba el {$field} para {$name}",
      sourceHash: "5b588c7e8bd64b7a72f4dba48922eac3d7bf76bf185e06b0b2a2ef9afb930945",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WhyProposed: modelEntry({
      text: "Por qué se propone {$value} para {$name}",
      sourceHash: "91c5a085b449148785ca1f42b7c579452ce603d06d1e5ccaae156f49ed488566",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WhyProposedFor: modelEntry({
      text: "Por qué se propone para {$name}",
      sourceHash: "54fc1d6db9cb0a8276d9095e5f54bf872345c95f1cf67fa8609a8ac1271c9d74",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WhyFixed: modelEntry({
      text: "Por qué se corrigió {$field} para {$name}",
      sourceHash: "044f7ca08edc543435894fcaf39590cd11fdd0bd59b6fca85e58eef27be67326",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CompareRows: modelEntry({
      text: "Filas {$first} y {$second}",
      sourceHash: "1ce716d85e9701bd307f4992ee7f128bc9ee6d9febd0c35a0960076a75eed4dc",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CompareRowsAbout: modelEntry({
      text: "Las dos filas una al lado de la otra, donde difieren",
      sourceHash: "75256fa13a73f549feec9b19f123d8d5fae27443af5abce72ada8851b38d085d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SeeRow: modelEntry({
      text: "consulte la fila {$name}",
      sourceHash: "4cc6755790ed5a68be3d5d26faaaca5ace5df69ca97ed58182d064c258c9fc3c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    RowReference: modelEntry({
      text: "fila {$name}",
      sourceHash: "94c67c852f0fe66c4835c1cf89a3df5ad93648ad260a1975e973089d9c62ed28",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    CompareWith: modelEntry({
      text: "compare con {$name}",
      sourceHash: "43963f5f99320c2e852768a85b447884b585d055ef2e1ab028da06fec7e79ca5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ChoicesFor: modelEntry({
      text: "Las opciones para {$name}; usted no tiene ninguna seleccionada por defecto",
      sourceHash: "830363e34939c2e2d9ae8d3a154c81dffc2f79486984641d1e207c5eb0d8ca1f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ForName: modelEntry({
      text: "para {$name}",
      sourceHash: "5bac02468ad55c2b2e2fb1e84709c7aa27706fc5f14a301dd1ce86d478b7e076",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ShowFields: modelEntry({
      text: "Mostrar {$fields} para la fila {$row}",
      sourceHash: "a19ccacb6e926ffa4235f8d6341b53a158f1a650a1593f9e1dc2c8c6b3a2165a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    HideFields: modelEntry({
      text: "Ocultar {$fields} para la fila {$row}",
      sourceHash: "0de554a3494ab946fae8158102f6a6200acde7fad399e4f549e3b971e2237268",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    OtherAnswersFor: modelEntry({
      text: "Otras respuestas para la fila {$row}",
      sourceHash: "0a92ae02569a5267fad08165243563370e6248f8d1fe621f5441907e472c051f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    OtherAnswersAbout: modelEntry({
      text: "Escriba un valor, excluya la fila {$row} o use la respuesta de la página para {$name}",
      sourceHash: "eafd08ba992805b609a3c654afb79b647c662da3ec023f783a43a827a8fac6bd",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PreviousDecision: modelEntry({
      text: "Decisión anterior",
      sourceHash: "133da80b78e67dc739b44fe36a27cb8513a8249d54faeb38144f1dd6c5e5676b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SkipDecision: modelEntry({
      text: "Saltar a la siguiente decisión",
      sourceHash: "0d8b4329638e1ec33673dd7a477a71f8a559f38b3f9a611e753452a6f7de328c",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionsMade: modelEntry({
      text: "Decisiones tomadas",
      sourceHash: "cddabe1066e91e9283429ed8d10871c2dc9004ab46bd959dac6c607fc98d8ef1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PutBack: modelEntry({
      text: "Volver a incluir",
      sourceHash: "4a0ee41d777b4ec433868c94fe57cd5d650a4f4970ea23c2d9ffc6f6bbb3c739",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LeaveRowOut: modelEntry({
      text: "Dejar fuera",
      sourceHash: "6c6f2d1cfcb72fd8fa5d2befa71e9bfac0fa34cb172f4ba06a3547ec04977aa3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Was: modelEntry({
      text: "era",
      sourceHash: "b63b99f6383ba713b57ddfc77737c5f71639fa6f4663efe60a66a8c6d114b545",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Now: modelEntry({
      text: "ahora",
      sourceHash: "ed5eb9a37e2d8231af3388319b941995f6dc8755c56043d0cc52b5fe405a87de",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    OtherField: modelEntry({
      text: "Otro {$field}",
      sourceHash: "3384cff389ba2be0aab974a951f90c47e1b85178a88891de395657591bcda7e1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeForGroup: modelEntry({
      text: "Escriba el {$field} que deben tener estas filas",
      sourceHash: "7db33c7070203e949878cdccff658f99ff6142d829e4f1b624cfe0f0c4e68bc6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    OtherGroupAnswers: modelEntry({
      text: "Otras respuestas para {$rows}",
      sourceHash: "328ea32687272bfd97c106a347df27dd6c4f881f659ff4ddec7e2c77d0e1d67d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    TypeOrLeaveGroup: modelEntry({
      text: "Escriba el {$field} que deben tener estas filas o déjelas fuera",
      sourceHash: "9e2ab3e2130c4f83c7d7f9b26e49a028225dd157aeb1176615e8f471075684a3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    InForce: modelEntry({
      text: "En vigor en {$rows}. Deshágalo aquí o en una fila desde su propio ¿Por qué?",
      sourceHash: "a44e981da56cb3d264e103cf746972640666d1e3b37da6b06611a03484ad45c7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    GroupWaiting: modelEntry({
      text: "Nada cambia en {$rows} hasta que elija.",
      sourceHash: "c1309d34bbeacae1535ba22cb645259cbc6fd15dfe818177a702464934421819",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    AcceptedSummary: modelEntry({
      text: "Con una corrección que aceptó",
      sourceHash: "fc26493a0631f1c6c4584bf347eac254185b4d06cb4a437f370c97085bf8e682",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    KeptSummary: modelEntry({
      text: "Conservada sobre una fila con la misma clave",
      sourceHash: "38438890ddcda6bdc958c6545bcc290608c6e2485111156625e88ec1dfb18d16",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    EditedSummary: modelEntry({
      text: "Con un valor que escribió o eligió",
      sourceHash: "dd18b997887cbfcbf6acfcaa089774adcb477cd9bb993c8fd632ebea84f0ee62",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    AutoSummary: modelEntry({
      text: "Corregida por una regla",
      sourceHash: "278c4a80241b7c2056a542ba4cdd0b60732db26daca865f74004832ee2c7268e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    PlainSummary: modelEntry({
      text: "Sin cambios respecto al archivo",
      sourceHash: "3db4a67e39ccf70b99e8f5328fa784e4e96c4e65b3bf4efd5eaf8c96e94c79cb",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DecisionsProgress: modelEntry({
      text: "Decisión {$at :integer} de {$total :integer}",
      sourceHash: "6c52822d2e64fbff3c3d3ee4b20edef2a172b212714449ba891344af933b03be",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    AlsoRow: modelEntry({
      text: "también fila {$row}, {$name}",
      sourceHash: "ee874f8e20c77769b612f8cc693871b1341f29a367ba0b8ee3f9fb8084ec75c1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SetField: modelEntry({
      text: "Establecer {$field}",
      sourceHash: "e6d23b9a2310498321ae8689934be3854e79a38db434ca965b985ac98ef5dee1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SettleRows: modelEntry({
      text: "{$rows} para resolver uno a la vez",
      sourceHash: "dd47470b65a92d9a6b7b43525eb25e67f057d3290e88fcd8741a129a07274872",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    GroupFieldTitle: modelEntry({
      text: "{$field} para {$rows}",
      sourceHash: "d7185f8edcb5d0cb911551e54d853c1b1ad4e58644092b1f5398fb66464e07f7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SpacesTrimmed: modelEntry({
      text: "Era {$value}: se eliminan los espacios alrededor",
      sourceHash: "09a2817ab441be58ce516d51550d096757dfe052125f8c480253d685bd909ea5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    WasEmpty: modelEntry({
      text: "Estaba vacío",
      sourceHash: "878c9c8fff1b9336e6cf0e8024ea69c2311bf952ebf6339d6939ef2b0fc6675f",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SpacesProposed: modelEntry({
      text: "espacios eliminados, propuesto",
      sourceHash: "6739832efc5978072c73bcb448022d417dc11bf9bdda5a81d9e15c287018f16e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    EmptyProposed: modelEntry({
      text: "estaba vacío, propuesto",
      sourceHash: "cd2a0a27c55376cce550fc4cc54d81cc8350720f2c1732e2a31d20101df942e1",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    EmptyValue: modelEntry({
      text: "vacío",
      sourceHash: "2e1cfa82b035c26cbbbdae632cea070514eb8b773f616aaeaf668e2f0be8f10d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    GroupButtonTicked: modelEntry({
      text: "{$action} para los {$count :integer} marcados",
      sourceHash: "948f4539abdd054a1537ada1afa2327a1c88332f2d6e95107ef1a8b492ca6919",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    GroupButtonAll: modelEntry({
      text: "{$action} para todos los {$count :integer}",
      sourceHash: "184a6026ed63a304fae2f346c2042550da61b0bfe8482ebeec09635bbcaa95e3",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Accept: modelEntry({
      text: "Aceptar",
      sourceHash: "89713b9c9c1b8f659c9f49db25e4a47886dd673fee248c3f650391f09a759cef",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    AcceptedValue: modelEntry({
      text: "aceptado",
      sourceHash: "070c160a6299c5438070b1aa737b14fc2992ed49579c14264884886a5876f971",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ProposedValue: modelEntry({
      text: "propuesto",
      sourceHash: "81e766d8978e574dc9655e6143e02bb7826dd82dbe0b84c7c969e91abee021c5",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReadByRule: modelEntry({
      text: "leído por una regla",
      sourceHash: "aa084256da40037e554cd0604594af3bc513f012a7ee2d8f4782ff34ccad5801",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    SuggestedByModel: modelEntry({
      text: "sugerido por el modelo",
      sourceHash: "46466d42b275eb3c2c92e4e3e9cfb4081bf6ed49030d61bf67b050c641e44466",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ModelSourceTip: modelEntry({
      text: "Sugerido por el modelo, no por una regla fija",
      sourceHash: "d9f668faf1e0735f18f09d21421d56807209c7c117767725775156a531ffee90",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ValueForName: modelEntry({
      text: "{$value} para {$name}",
      sourceHash: "a438ba3a65dcfbae6c186dd2ab0ca7ef5a75030626490a0ee5fea8fb365e0c6e",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    FixedForName: modelEntry({
      text: "Se fijó {$field} para {$name}",
      sourceHash: "77aebcf231702798df0a5ba8c0ceff30dab68907b6701a15c377ac6ad16ba184",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReviewIndividually: modelEntry({
      text: "Revise {$count :integer} uno por uno",
      sourceHash: "c888f2dbcdd2494bbb492965254fdf282099b9cf4ce07a290a865fe222999204",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadReloadTitle: modelEntry({
      text: "Hay una versión más reciente disponible",
      sourceHash: "cc08ac9a658c2cd086801be9fcb3c2f922e7e1b5fd5f445631076c569f49b645",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadReload: modelEntry({
      text: "Recargue la página para continuar.",
      sourceHash: "8c5347ff5998ec713a745367c862623a25b5cd3eaa1fbe6492538a4d841fd592",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadFailureTitle: modelEntry({
      text: "Se produjo un error en nuestro sistema",
      sourceHash: "dda10dd71353db2e6769cbe73eb41a3e200ab6fefc3074f1314fefe683ff0580",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    DownloadCheckBeforeRetry: modelEntry({
      text: "Es posible que no se haya completado. Recargue la página para ver qué se ha guardado antes de volver a intentarlo.",
      sourceHash: "58a2d4706dbafd6132d90c76b9fca67973fae7f79d8863d38f4158f2d1791920",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ReloadButton: modelEntry({
      text: "Recargar",
      sourceHash: "bdc090ec61e3fcfc65f469951dfe00f3f2ecfc6003c44deac8e05b7237092de6",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    UseSuggested: modelEntry({
      text: "Usar {$value} (sugerido)",
      sourceHash: "4a69f8523cbb150c89f86ba6ef8093bc9d67099f7d49910209e8a939b9964081",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    MoreAnswers: modelEntry({
      text: "Más respuestas",
      sourceHash: "86f0d431930b9a074b7f62e2c1b65d04841b64750ce05716d28c8f1babadfc01",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    Downloading: modelEntry({
      text: "Preparando el CSV…",
      sourceHash: "0d968225e84152297afa71e8248315bf8c95241ab16ba151d498fd4538570e73",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionAccepted: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 corrección aceptada}}\n* {{{$count} correcciones aceptadas}}",
      sourceHash: "964cdadf27f190265b2e48554c49330bff332501c25f07631cb8c530329f1082",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionKept: modelEntry({
      text: ".input {$count :integer}\n.match $count\n0 {{Fila conservada}}\n1 {{Fila conservada, se omitió 1 fila más}}\n* {{Fila conservada, se omitieron {$count} filas más}}",
      sourceHash: "5442877a76ccff6ac8bec8151ddf4344ee490b2f0088563b3803d192d1d65da7",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionSet: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila establecida en {$value}}}\n* {{{$count} filas establecidas en {$value}}}",
      sourceHash: "29273ab4eccb27d03c87b2038debd9c5926918f1a8f4b6fddbeed1ef7f385eec",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionLeftOut: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 fila omitida}}\n* {{{$count} filas omitidas}}",
      sourceHash: "a7609a830c42df3139d92e4ed0a05b706299cb11e310e740701606b4291b1de2",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionPutBack: modelEntry({
      text: "Fila restaurada",
      sourceHash: "67faae66d1e327b0b7a1454f00f180c6197c7f2fd4d349491248a62a55d03d70",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionStaysOut: modelEntry({
      text: "La fila {$name} sigue excluida. {$reason}",
      sourceHash: "ca2945ecddb9e92c27090fc4a63cc2f517add335770eb4ed1263647e1da7f18d",
      model: "anthropic/claude-opus-5.6",
      on: "2026-12-29",
      reviewed: false
    }),
    ActionChanged: modelEntry({
      text: "Valor cambiado",
      sourceHash: "6c223e097ac7bb69493198ae833aa8dcfe86aa1fe2a39b5ce9869768643a2241",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionFixUndone: modelEntry({
      text: "Corrección deshecha",
      sourceHash: "40ac7261092a15c6b9d31e39ca32a4200f53ce7bd576ab0fc35516893a0bc20b",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionProposalRejected: modelEntry({
      text: "Propuesta rechazada",
      sourceHash: "ad35cb885cad67f2066e859bb5942b2ac16f6c418591c33c1ffc6d3302f14e9d",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionFixesUndone: modelEntry({
      text: ".input {$count :integer}\n.match $count\n1 {{1 corrección deshecha}}\n* {{{$count} correcciones deshechas}}",
      sourceHash: "6cfc3a429e13a3f1d6b31bc97365ababd6db82f9a5c2d262461f67c0d675d070",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionUndone: modelEntry({
      text: "Deshecho: {$step}",
      sourceHash: "b04b3de9ecf50b8e1c5d1e36df575c2157d5a144a3c979ccca4c6163e41d5843",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    ActionRedone: modelEntry({
      text: "Rehecho: {$step}",
      sourceHash: "9e4766d2d3eeb960e5a42c56bd871801b9cf3bc69b2adeb5e3283694733ab17a",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LeftOutByPerson: modelEntry({
      text: "Ha omitido esta fila.",
      sourceHash: "0b10672e5eb11712386da593af933229112cb75d2aa0244b5d952a2c63ba46ab",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    }),
    LeftOutForKept: modelEntry({
      text: "La fila {$name} se conservó, por lo que esta fila queda excluida.",
      sourceHash: "7b36e9e140dd2bc5a149ff3f572dade483c72e26ce41e454a560578fefabc8a4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-04",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof RegionControl>
