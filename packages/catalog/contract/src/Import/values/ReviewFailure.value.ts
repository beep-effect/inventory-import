/**
 * The facts behind a refusal or an outcome discovered while writing an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

const FileName = S.String.annotateKey({ description: "The name of the file being imported" })
const Sku = S.String.annotateKey({ description: "The SKU the decision refers to" })
const Name = S.String.annotateKey({ description: "The affected item's name" })
const Others = S.Natural.annotateKey({ description: "The number of other items that changed" })
const Named = S.Array(S.String.annotateKey({ description: "One field that was matched again" })).annotateKey({
  description: "The fields whose matching changed"
})
const Rows = S.Natural.annotateKey({ description: "The number of rows affected by the matching change" })

/**
 * Facts about an import refusal or write outcome
 *
 * **Details**
 *
 * A review failure as data before anyone reads it.
 *
 * @category models
 */
export const ReviewFailure = S.TaggedUnion({
  MissingImport: {},
  MissingColumn: { fileName: FileName },
  AlreadyImported: { fileName: FileName },
  MissingUpload: {},
  MovedConfirm: {},
  MovedDownload: {},
  MovedReviewDownload: {},
  Ahead: {},
  BusyDraft: {},
  BusyItems: {},
  BusyBoth: {},
  Retry: {},
  StillWriting: { fileName: FileName },
  StillTakingBack: {},
  MovedTakeBack: { fileName: FileName },
  MovedRemove: { fileName: FileName },
  KeptOpen: { fileName: FileName },
  KeptConfirmed: { fileName: FileName },
  ChangedItem: { sku: Sku, name: Name },
  ChangedCompared: { sku: Sku, name: Name, others: Others },
  ChangedReplacement: { sku: Sku, name: Name, others: Others },
  AsWritten: { text: S.String.annotateKey({ description: "The original recorded words of a legacy outcome" }) },
  AlreadyStoredAtWrite: {},
  ChangedAfterConfirm: { sku: Sku },
  KeptChangedSince: { sku: Sku },
  OneFieldOneRow: { named: Named, rows: Rows },
  OneFieldSeveralRows: { named: Named, rows: Rows },
  SeveralFieldsOneRow: { named: Named, rows: Rows },
  SeveralFieldsSeveralRows: { named: Named, rows: Rows }
}).pipe($I.annotate("ReviewFailure", { description: "Facts about an import refusal or write outcome" }))
export type ReviewFailure = typeof ReviewFailure.Type
export declare namespace ReviewFailure {
  export type MissingImport = Extract<ReviewFailure, { readonly _tag: "MissingImport" }>
  export namespace MissingImport {
    export type Encoded = { readonly _tag: "MissingImport" }
  }
  export type MissingColumn = Extract<ReviewFailure, { readonly _tag: "MissingColumn" }>
  export namespace MissingColumn {
    export type Encoded = { readonly _tag: "MissingColumn"; readonly fileName: string }
  }
  export type AlreadyImported = Extract<ReviewFailure, { readonly _tag: "AlreadyImported" }>
  export namespace AlreadyImported {
    export type Encoded = { readonly _tag: "AlreadyImported"; readonly fileName: string }
  }
  export type MissingUpload = Extract<ReviewFailure, { readonly _tag: "MissingUpload" }>
  export namespace MissingUpload {
    export type Encoded = { readonly _tag: "MissingUpload" }
  }
  export type MovedConfirm = Extract<ReviewFailure, { readonly _tag: "MovedConfirm" }>
  export namespace MovedConfirm {
    export type Encoded = { readonly _tag: "MovedConfirm" }
  }
  export type Ahead = Extract<ReviewFailure, { readonly _tag: "Ahead" }>
  export namespace Ahead {
    export type Encoded = { readonly _tag: "Ahead" }
  }
  export type BusyDraft = Extract<ReviewFailure, { readonly _tag: "BusyDraft" }>
  export namespace BusyDraft {
    export type Encoded = { readonly _tag: "BusyDraft" }
  }
  export type BusyItems = Extract<ReviewFailure, { readonly _tag: "BusyItems" }>
  export namespace BusyItems {
    export type Encoded = { readonly _tag: "BusyItems" }
  }
  export type BusyBoth = Extract<ReviewFailure, { readonly _tag: "BusyBoth" }>
  export namespace BusyBoth {
    export type Encoded = { readonly _tag: "BusyBoth" }
  }
  export type Retry = Extract<ReviewFailure, { readonly _tag: "Retry" }>
  export namespace Retry {
    export type Encoded = { readonly _tag: "Retry" }
  }
  export type StillWriting = Extract<ReviewFailure, { readonly _tag: "StillWriting" }>
  export namespace StillWriting {
    export type Encoded = { readonly _tag: "StillWriting"; readonly fileName: string }
  }
  export type StillTakingBack = Extract<ReviewFailure, { readonly _tag: "StillTakingBack" }>
  export namespace StillTakingBack {
    export type Encoded = { readonly _tag: "StillTakingBack" }
  }
  export type MovedTakeBack = Extract<ReviewFailure, { readonly _tag: "MovedTakeBack" }>
  export namespace MovedTakeBack {
    export type Encoded = { readonly _tag: "MovedTakeBack"; readonly fileName: string }
  }
  export type MovedRemove = Extract<ReviewFailure, { readonly _tag: "MovedRemove" }>
  export namespace MovedRemove {
    export type Encoded = { readonly _tag: "MovedRemove"; readonly fileName: string }
  }
  export type KeptOpen = Extract<ReviewFailure, { readonly _tag: "KeptOpen" }>
  export namespace KeptOpen {
    export type Encoded = { readonly _tag: "KeptOpen"; readonly fileName: string }
  }
  export type KeptConfirmed = Extract<ReviewFailure, { readonly _tag: "KeptConfirmed" }>
  export namespace KeptConfirmed {
    export type Encoded = { readonly _tag: "KeptConfirmed"; readonly fileName: string }
  }
  export type ChangedItem = Extract<ReviewFailure, { readonly _tag: "ChangedItem" }>
  export namespace ChangedItem {
    export type Encoded = { readonly _tag: "ChangedItem"; readonly sku: string; readonly name: string }
  }
  export type ChangedCompared = Extract<ReviewFailure, { readonly _tag: "ChangedCompared" }>
  export namespace ChangedCompared {
    export type Encoded = {
      readonly _tag: "ChangedCompared"
      readonly sku: string
      readonly name: string
      readonly others: number
    }
  }
  export type ChangedReplacement = Extract<ReviewFailure, { readonly _tag: "ChangedReplacement" }>
  export namespace ChangedReplacement {
    export type Encoded = {
      readonly _tag: "ChangedReplacement"
      readonly sku: string
      readonly name: string
      readonly others: number
    }
  }
  export type AsWritten = Extract<ReviewFailure, { readonly _tag: "AsWritten" }>
  export namespace AsWritten {
    export type Encoded = { readonly _tag: "AsWritten"; readonly text: string }
  }
  export type AlreadyStoredAtWrite = Extract<ReviewFailure, { readonly _tag: "AlreadyStoredAtWrite" }>
  export namespace AlreadyStoredAtWrite {
    export type Encoded = { readonly _tag: "AlreadyStoredAtWrite" }
  }
  export type ChangedAfterConfirm = Extract<ReviewFailure, { readonly _tag: "ChangedAfterConfirm" }>
  export namespace ChangedAfterConfirm {
    export type Encoded = { readonly _tag: "ChangedAfterConfirm"; readonly sku: string }
  }
  export type KeptChangedSince = Extract<ReviewFailure, { readonly _tag: "KeptChangedSince" }>
  export namespace KeptChangedSince {
    export type Encoded = { readonly _tag: "KeptChangedSince"; readonly sku: string }
  }
  export type OneFieldOneRow = Extract<ReviewFailure, { readonly _tag: "OneFieldOneRow" }>
  export namespace OneFieldOneRow {
    export type Encoded = {
      readonly _tag: "OneFieldOneRow"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  export type OneFieldSeveralRows = Extract<ReviewFailure, { readonly _tag: "OneFieldSeveralRows" }>
  export namespace OneFieldSeveralRows {
    export type Encoded = {
      readonly _tag: "OneFieldSeveralRows"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  export type SeveralFieldsOneRow = Extract<ReviewFailure, { readonly _tag: "SeveralFieldsOneRow" }>
  export namespace SeveralFieldsOneRow {
    export type Encoded = {
      readonly _tag: "SeveralFieldsOneRow"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  export type SeveralFieldsSeveralRows = Extract<ReviewFailure, { readonly _tag: "SeveralFieldsSeveralRows" }>
  export namespace SeveralFieldsSeveralRows {
    export type Encoded = {
      readonly _tag: "SeveralFieldsSeveralRows"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  export type Encoded =
    | MissingImport.Encoded
    | MissingColumn.Encoded
    | AlreadyImported.Encoded
    | MissingUpload.Encoded
    | MovedConfirm.Encoded
    | { readonly _tag: "MovedDownload" }
    | { readonly _tag: "MovedReviewDownload" }
    | Ahead.Encoded
    | BusyDraft.Encoded
    | BusyItems.Encoded
    | BusyBoth.Encoded
    | Retry.Encoded
    | StillWriting.Encoded
    | StillTakingBack.Encoded
    | MovedTakeBack.Encoded
    | MovedRemove.Encoded
    | KeptOpen.Encoded
    | KeptConfirmed.Encoded
    | ChangedItem.Encoded
    | ChangedCompared.Encoded
    | ChangedReplacement.Encoded
    | AsWritten.Encoded
    | AlreadyStoredAtWrite.Encoded
    | ChangedAfterConfirm.Encoded
    | KeptChangedSince.Encoded
    | OneFieldOneRow.Encoded
    | OneFieldSeveralRows.Encoded
    | SeveralFieldsOneRow.Encoded
    | SeveralFieldsSeveralRows.Encoded
}
