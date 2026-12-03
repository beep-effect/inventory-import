/**
 * The facts behind a refusal or an outcome discovered while writing an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** A review failure as data before anyone reads it. */
export const ReviewFailure = S.TaggedUnion({
  MissingImport: {},
  MissingColumn: { fileName: S.String },
  AlreadyImported: { fileName: S.String },
  MissingUpload: {},
  MovedConfirm: {},
  Ahead: {},
  BusyDraft: {},
  BusyItems: {},
  BusyBoth: {},
  Retry: {},
  StillWriting: { fileName: S.String },
  StillTakingBack: {},
  MovedTakeBack: { fileName: S.String },
  MovedRemove: { fileName: S.String },
  KeptOpen: { fileName: S.String },
  KeptConfirmed: { fileName: S.String },
  ChangedItem: { sku: S.String, name: S.String },
  ChangedCompared: { sku: S.String, name: S.String, others: S.Natural },
  ChangedReplacement: { sku: S.String, name: S.String, others: S.Natural },
  AsWritten: { text: S.String },
  AlreadyStoredAtWrite: {},
  ChangedAfterConfirm: { sku: S.String },
  KeptChangedSince: { sku: S.String },
  OneFieldOneRow: { named: S.Array(S.String), rows: S.Natural },
  OneFieldSeveralRows: { named: S.Array(S.String), rows: S.Natural },
  SeveralFieldsOneRow: { named: S.Array(S.String), rows: S.Natural },
  SeveralFieldsSeveralRows: { named: S.Array(S.String), rows: S.Natural }
}).annotate({ identifier: "ReviewFailure", description: "Facts about an import refusal or write outcome" })
export type ReviewFailure = typeof ReviewFailure.Type
export declare namespace ReviewFailure {
  export type Encoded =
    | { readonly _tag: "MissingImport" }
    | { readonly _tag: "MissingColumn"; readonly fileName: string }
    | { readonly _tag: "AlreadyImported"; readonly fileName: string }
    | { readonly _tag: "MissingUpload" }
    | { readonly _tag: "MovedConfirm" }
    | { readonly _tag: "Ahead" }
    | { readonly _tag: "BusyDraft" }
    | { readonly _tag: "BusyItems" }
    | { readonly _tag: "BusyBoth" }
    | { readonly _tag: "Retry" }
    | { readonly _tag: "StillWriting"; readonly fileName: string }
    | { readonly _tag: "StillTakingBack" }
    | { readonly _tag: "MovedTakeBack"; readonly fileName: string }
    | { readonly _tag: "MovedRemove"; readonly fileName: string }
    | { readonly _tag: "KeptOpen"; readonly fileName: string }
    | { readonly _tag: "KeptConfirmed"; readonly fileName: string }
    | { readonly _tag: "ChangedItem"; readonly sku: string; readonly name: string }
    | { readonly _tag: "ChangedCompared"; readonly sku: string; readonly name: string; readonly others: number }
    | { readonly _tag: "ChangedReplacement"; readonly sku: string; readonly name: string; readonly others: number }
    | { readonly _tag: "AsWritten"; readonly text: string }
    | { readonly _tag: "AlreadyStoredAtWrite" }
    | { readonly _tag: "ChangedAfterConfirm"; readonly sku: string }
    | { readonly _tag: "KeptChangedSince"; readonly sku: string }
    | { readonly _tag: "OneFieldOneRow"; readonly named: ReadonlyArray<string>; readonly rows: number }
    | { readonly _tag: "OneFieldSeveralRows"; readonly named: ReadonlyArray<string>; readonly rows: number }
    | { readonly _tag: "SeveralFieldsOneRow"; readonly named: ReadonlyArray<string>; readonly rows: number }
    | { readonly _tag: "SeveralFieldsSeveralRows"; readonly named: ReadonlyArray<string>; readonly rows: number }
}
