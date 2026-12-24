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
 * @see {@link ReviewFailure.Encoded} for cases such as `MovedDownload` and `MovedReviewDownload`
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
  DecisionsInConfirm: {},
  BusyDraft: {},
  BusyItems: {},
  BusyBoth: {},
  Retry: {},
  StillWriting: { fileName: FileName },
  StillTakingBack: {},
  MovedTakeBack: { fileName: FileName },
  MovedRemove: { fileName: FileName },
  KeptDuringTakeBack: {},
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
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MissingImport"`.
   *
   * @category models
   */
  export type MissingImport = Extract<ReviewFailure, { readonly _tag: "MissingImport" }>
  /**
   * The wire representation of the `MissingImport` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingImport {
    /**
     * The `MissingImport` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MissingImport" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MissingColumn"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type MissingColumn = Extract<ReviewFailure, { readonly _tag: "MissingColumn" }>
  /**
   * The wire representation of the `MissingColumn` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingColumn {
    /**
     * The `MissingColumn` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MissingColumn"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"AlreadyImported"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type AlreadyImported = Extract<ReviewFailure, { readonly _tag: "AlreadyImported" }>
  /**
   * The wire representation of the `AlreadyImported` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AlreadyImported {
    /**
     * The `AlreadyImported` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "AlreadyImported"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MissingUpload"`.
   *
   * @category models
   */
  export type MissingUpload = Extract<ReviewFailure, { readonly _tag: "MissingUpload" }>
  /**
   * The wire representation of the `MissingUpload` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingUpload {
    /**
     * The `MissingUpload` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MissingUpload" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MovedConfirm"`.
   *
   * @category models
   */
  export type MovedConfirm = Extract<ReviewFailure, { readonly _tag: "MovedConfirm" }>
  /**
   * The wire representation of the `MovedConfirm` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MovedConfirm {
    /**
     * The `MovedConfirm` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MovedConfirm" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"Ahead"`.
   *
   * @category models
   */
  export type Ahead = Extract<ReviewFailure, { readonly _tag: "Ahead" }>
  /**
   * The wire representation of the `Ahead` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ahead {
    /**
     * The `Ahead` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Ahead" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"DecisionsInConfirm"`.
   *
   * @category models
   */
  export type DecisionsInConfirm = Extract<ReviewFailure, { readonly _tag: "DecisionsInConfirm" }>
  /**
   * The wire representation of the `DecisionsInConfirm` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DecisionsInConfirm {
    /**
     * The `DecisionsInConfirm` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "DecisionsInConfirm" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"BusyDraft"`.
   *
   * @category models
   */
  export type BusyDraft = Extract<ReviewFailure, { readonly _tag: "BusyDraft" }>
  /**
   * The wire representation of the `BusyDraft` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BusyDraft {
    /**
     * The `BusyDraft` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "BusyDraft" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"BusyItems"`.
   *
   * @category models
   */
  export type BusyItems = Extract<ReviewFailure, { readonly _tag: "BusyItems" }>
  /**
   * The wire representation of the `BusyItems` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BusyItems {
    /**
     * The `BusyItems` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "BusyItems" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"BusyBoth"`.
   *
   * @category models
   */
  export type BusyBoth = Extract<ReviewFailure, { readonly _tag: "BusyBoth" }>
  /**
   * The wire representation of the `BusyBoth` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BusyBoth {
    /**
     * The `BusyBoth` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "BusyBoth" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"Retry"`.
   *
   * @category models
   */
  export type Retry = Extract<ReviewFailure, { readonly _tag: "Retry" }>
  /**
   * The wire representation of the `Retry` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Retry {
    /**
     * The `Retry` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Retry" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"StillWriting"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type StillWriting = Extract<ReviewFailure, { readonly _tag: "StillWriting" }>
  /**
   * The wire representation of the `StillWriting` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StillWriting {
    /**
     * The `StillWriting` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "StillWriting"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"StillTakingBack"`.
   *
   * @category models
   */
  export type StillTakingBack = Extract<ReviewFailure, { readonly _tag: "StillTakingBack" }>
  /**
   * The wire representation of the `StillTakingBack` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StillTakingBack {
    /**
     * The `StillTakingBack` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "StillTakingBack" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MovedTakeBack"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type MovedTakeBack = Extract<ReviewFailure, { readonly _tag: "MovedTakeBack" }>
  /**
   * The wire representation of the `MovedTakeBack` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MovedTakeBack {
    /**
     * The `MovedTakeBack` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MovedTakeBack"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"MovedRemove"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type MovedRemove = Extract<ReviewFailure, { readonly _tag: "MovedRemove" }>
  /**
   * The wire representation of the `MovedRemove` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MovedRemove {
    /**
     * The `MovedRemove` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "MovedRemove"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"KeptDuringTakeBack"`.
   *
   * @category models
   */
  export type KeptDuringTakeBack = Extract<ReviewFailure, { readonly _tag: "KeptDuringTakeBack" }>
  /**
   * The wire representation of the `KeptDuringTakeBack` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptDuringTakeBack {
    /**
     * The `KeptDuringTakeBack` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptDuringTakeBack" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"KeptOpen"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type KeptOpen = Extract<ReviewFailure, { readonly _tag: "KeptOpen" }>
  /**
   * The wire representation of the `KeptOpen` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptOpen {
    /**
     * The `KeptOpen` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptOpen"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"KeptConfirmed"`. Read the decoded payload from `fileName`.
   *
   * @category models
   */
  export type KeptConfirmed = Extract<ReviewFailure, { readonly _tag: "KeptConfirmed" }>
  /**
   * The wire representation of the `KeptConfirmed` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptConfirmed {
    /**
     * The `KeptConfirmed` case of `ReviewFailure` in its serialized form, with `fileName`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptConfirmed"; readonly fileName: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"ChangedItem"`.
   *
   * @category models
   */
  export type ChangedItem = Extract<ReviewFailure, { readonly _tag: "ChangedItem" }>
  /**
   * The wire representation of the `ChangedItem` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ChangedItem {
    /**
     * The `ChangedItem` case of `ReviewFailure` in its serialized form, with `sku`, `name`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "ChangedItem"; readonly sku: string; readonly name: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"ChangedCompared"`.
   *
   * @category models
   */
  export type ChangedCompared = Extract<ReviewFailure, { readonly _tag: "ChangedCompared" }>
  /**
   * The wire representation of the `ChangedCompared` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ChangedCompared {
    /**
     * The `ChangedCompared` case of `ReviewFailure` in its serialized form, with `sku`, `name`, `others`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "ChangedCompared"
      readonly sku: string
      readonly name: string
      readonly others: number
    }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"ChangedReplacement"`.
   *
   * @category models
   */
  export type ChangedReplacement = Extract<ReviewFailure, { readonly _tag: "ChangedReplacement" }>
  /**
   * The wire representation of the `ChangedReplacement` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ChangedReplacement {
    /**
     * The `ChangedReplacement` case of `ReviewFailure` in its serialized form, with `sku`, `name`, `others`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "ChangedReplacement"
      readonly sku: string
      readonly name: string
      readonly others: number
    }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"AsWritten"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type AsWritten = Extract<ReviewFailure, { readonly _tag: "AsWritten" }>
  /**
   * The wire representation of the `AsWritten` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AsWritten {
    /**
     * The `AsWritten` case of `ReviewFailure` in its serialized form, with `text`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "AsWritten"; readonly text: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"AlreadyStoredAtWrite"`.
   *
   * @category models
   */
  export type AlreadyStoredAtWrite = Extract<ReviewFailure, { readonly _tag: "AlreadyStoredAtWrite" }>
  /**
   * The wire representation of the `AlreadyStoredAtWrite` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AlreadyStoredAtWrite {
    /**
     * The `AlreadyStoredAtWrite` case of `ReviewFailure` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "AlreadyStoredAtWrite" }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"ChangedAfterConfirm"`. Read the decoded payload from `sku`.
   *
   * @category models
   */
  export type ChangedAfterConfirm = Extract<ReviewFailure, { readonly _tag: "ChangedAfterConfirm" }>
  /**
   * The wire representation of the `ChangedAfterConfirm` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ChangedAfterConfirm {
    /**
     * The `ChangedAfterConfirm` case of `ReviewFailure` in its serialized form, with `sku`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "ChangedAfterConfirm"; readonly sku: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"KeptChangedSince"`. Read the decoded payload from `sku`.
   *
   * @category models
   */
  export type KeptChangedSince = Extract<ReviewFailure, { readonly _tag: "KeptChangedSince" }>
  /**
   * The wire representation of the `KeptChangedSince` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptChangedSince {
    /**
     * The `KeptChangedSince` case of `ReviewFailure` in its serialized form, with `sku`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptChangedSince"; readonly sku: string }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"OneFieldOneRow"`.
   *
   * @category models
   */
  export type OneFieldOneRow = Extract<ReviewFailure, { readonly _tag: "OneFieldOneRow" }>
  /**
   * The wire representation of the `OneFieldOneRow` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OneFieldOneRow {
    /**
     * The `OneFieldOneRow` case of `ReviewFailure` in its serialized form, with `named`, `rows`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "OneFieldOneRow"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"OneFieldSeveralRows"`.
   *
   * @category models
   */
  export type OneFieldSeveralRows = Extract<ReviewFailure, { readonly _tag: "OneFieldSeveralRows" }>
  /**
   * The wire representation of the `OneFieldSeveralRows` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OneFieldSeveralRows {
    /**
     * The `OneFieldSeveralRows` case of `ReviewFailure` in its serialized form, with `named`, `rows`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "OneFieldSeveralRows"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"SeveralFieldsOneRow"`.
   *
   * @category models
   */
  export type SeveralFieldsOneRow = Extract<ReviewFailure, { readonly _tag: "SeveralFieldsOneRow" }>
  /**
   * The wire representation of the `SeveralFieldsOneRow` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SeveralFieldsOneRow {
    /**
     * The `SeveralFieldsOneRow` case of `ReviewFailure` in its serialized form, with `named`, `rows`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "SeveralFieldsOneRow"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  /**
   * Narrows `ReviewFailure` to records whose `_tag` is `"SeveralFieldsSeveralRows"`.
   *
   * @category models
   */
  export type SeveralFieldsSeveralRows = Extract<ReviewFailure, { readonly _tag: "SeveralFieldsSeveralRows" }>
  /**
   * The wire representation of the `SeveralFieldsSeveralRows` case of `ReviewFailure` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SeveralFieldsSeveralRows {
    /**
     * The `SeveralFieldsSeveralRows` case of `ReviewFailure` in its serialized form, with `named`, `rows`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "SeveralFieldsSeveralRows"
      readonly named: ReadonlyArray<string>
      readonly rows: number
    }
  }
  /**
   * The encoded form accepted by the `ReviewFailure` schema.
   *
   * @see {@link ReviewFailure} for the schema that checks cases such as `MovedDownload` and `MovedReviewDownload`
   * @category models
   */
  export type Encoded =
    | MissingImport.Encoded
    | MissingColumn.Encoded
    | AlreadyImported.Encoded
    | MissingUpload.Encoded
    | MovedConfirm.Encoded
    | { readonly _tag: "MovedDownload" }
    | { readonly _tag: "MovedReviewDownload" }
    | Ahead.Encoded
    | DecisionsInConfirm.Encoded
    | BusyDraft.Encoded
    | BusyItems.Encoded
    | BusyBoth.Encoded
    | Retry.Encoded
    | StillWriting.Encoded
    | StillTakingBack.Encoded
    | MovedTakeBack.Encoded
    | MovedRemove.Encoded
    | KeptDuringTakeBack.Encoded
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
