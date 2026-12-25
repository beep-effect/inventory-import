/**
 * What the catalog's tables hold in memory, a row of each: the shapes `Catalog.memory.ts` keeps its state in.
 * Public because `CatalogState` names them; the twins and their steps under `internal/` read them from here. The one
 * thing not to break: the state and every twin step read these same row shapes, declared once here.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { Draft } from "./Import/values/Draft.value.ts"
import { $I } from "./internal/identity.ts"

/**
 * The in-memory upload record.
 *
 * @see {@link MemUpload.Encoded} for fields such as `organizationId` and `actorId`
 * @category models
 */
export class MemUpload extends S.Opaque<MemUpload, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    actorId: MemberId,
    actorName: S.String,
    key: S.String,
    id: ImportId,
    head: StagedHead,
    headJson: S.String,
    rowCount: S.Finite,
    chunkCount: S.Finite,
    createdAt: S.DateTimeUtc,
    chunks: S.Array(S.Struct({ seq: S.Finite, rows: S.Array(StagedRow) }))
  }).pipe($I.annotate("MemUpload", { description: "The in-memory upload record." }))
) {}
export declare namespace MemUpload {
  /**
   * The `MemUpload` shape as it is encoded.
   *
   * @see {@link MemUpload} for the schema that checks fields such as `organizationId` and `actorId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly actorId: string
    readonly actorName: string
    readonly key: string
    readonly id: string
    readonly head: StagedHead.Encoded
    readonly headJson: string
    readonly rowCount: number
    readonly chunkCount: number
    readonly createdAt: DateTime.Utc
    readonly chunks: ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow.Encoded> }>
  }
}

/**
 * The in-memory decision record.
 *
 * @see {@link MemDecision.Encoded} for fields such as `rowId` and `json`
 * @category models
 */
export class MemDecision extends S.Opaque<MemDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String,
    json: S.String,
    decision: RowDecision,
    author: S.String,
    authorId: S.String,
    savedAt: S.Finite,
    lastSavedBy: S.String,
    lastSavedOn: S.Finite
  }).pipe($I.annotate("MemDecision", { description: "The in-memory decision record." }))
) {}
export declare namespace MemDecision {
  /**
   * The `MemDecision` shape as it is encoded.
   *
   * @see {@link MemDecision} for the schema that checks fields such as `rowId` and `json`
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly json: string
    readonly decision: RowDecision.Encoded
    readonly author: string
    readonly authorId: string
    readonly savedAt: number
    readonly lastSavedBy: string
    readonly lastSavedOn: number
  }
}

/**
 * What a save leaves for the store to fill in of each decision it names.
 *
 * @category models
 */
export type MemSet = Pick<MemDecision, "rowId" | "json" | "decision">

/**
 * The in-memory draft record.
 *
 * @see {@link MemDraft.Encoded} for fields such as `organizationId` and `draft`
 * @category models
 */
export class MemDraft extends S.Opaque<MemDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    draft: Draft,
    rows: S.Array(StagedRow),
    decisions: S.Array(MemDecision),
    saves: S.Finite
  }).pipe($I.annotate("MemDraft", { description: "The in-memory draft record." }))
) {}
export declare namespace MemDraft {
  /**
   * The `MemDraft` shape as it is encoded.
   *
   * @see {@link MemDraft} for the schema that checks fields such as `organizationId` and `draft`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly draft: Draft.Encoded
    readonly rows: ReadonlyArray<StagedRow.Encoded>
    readonly decisions: ReadonlyArray<MemDecision.Encoded>
    readonly saves: number
  }
}

// Who last changed an item and when: the two together, or neither for an item unchanged since its create.
/**
 * Who last changed an in-memory item, and when.
 *
 * @see {@link MemUpdate.Encoded} for the `by` and `at` fields
 * @category models
 */
export class MemUpdate extends S.Opaque<MemUpdate, { readonly brand: unique symbol }>()(
  S.Struct({ by: S.String, at: S.DateTimeUtc }).pipe(
    $I.annotate("MemUpdate", {
      description: "Who last changed an in-memory item, and when."
    })
  )
) {}
export declare namespace MemUpdate {
  /**
   * The `MemUpdate` shape as it is encoded.
   *
   * @see {@link MemUpdate} for the schema that checks the `by` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly by: string
    readonly at: DateTime.Utc
  }
}

/**
 * The in-memory item record.
 *
 * @see {@link MemItem.Encoded} for fields such as `organizationId` and `item`
 * @category models
 */
export class MemItem extends S.Opaque<MemItem, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    item: StoredItem,
    importId: ImportId,
    confirm: ConfirmId,
    rowNumber: S.Finite,
    part: S.Finite,
    updated: S.Option(MemUpdate)
  }).pipe($I.annotate("MemItem", { description: "The in-memory item record." }))
) {}
export declare namespace MemItem {
  /**
   * The `MemItem` shape as it is encoded.
   *
   * @see {@link MemItem} for the schema that checks fields such as `organizationId` and `item`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly item: StoredItem.Encoded
    readonly importId: string
    readonly confirm: string
    readonly rowNumber: number
    readonly part: number
    readonly updated: O.Option<MemUpdate.Encoded>
  }
}

// A confirm's take-back: who took it back and when, and what it did to the confirm's items. None while in force.
/**
 * The take-back of an in-memory confirm, with its counts.
 *
 * @see {@link MemTakeBack.Encoded} for fields such as `withLine` and `id`
 * @category models
 */
export class MemTakeBack extends S.Opaque<MemTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    withLine: S.Boolean.pipe(S.annotateKey({ description: "Whether the original write stored its Activity line" })),
    id: S.String,
    byName: S.String,
    at: S.DateTimeUtc,
    removed: S.Natural,
    restored: S.Natural,
    kept: S.Natural,
    finishedLate: BoolKeyDefaultFalse
  }).pipe($I.annotate("MemTakeBack", { description: "The take-back of an in-memory confirm, with its counts." }))
) {}
export declare namespace MemTakeBack {
  /**
   * The `MemTakeBack` shape as it is encoded.
   *
   * @see {@link MemTakeBack} for the schema that checks fields such as `withLine` and `id`
   * @category models
   */
  export interface Encoded {
    readonly withLine: boolean
    readonly id: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly removed: number
    readonly restored: number
    readonly kept: number
    readonly finishedLate?: boolean
  }
}

/**
 * The in-memory confirm record.
 *
 * @see {@link MemConfirm.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class MemConfirm extends S.Opaque<MemConfirm, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    id: ConfirmId,
    byName: S.String,
    at: S.DateTimeUtc,
    created: S.Natural,
    updated: S.Natural,
    already: S.Natural,
    notImported: S.Natural,
    finishedLate: BoolKeyDefaultFalse,
    takeBack: S.Option(MemTakeBack)
  }).pipe($I.annotate("MemConfirm", { description: "The in-memory confirm record." }))
) {}
export declare namespace MemConfirm {
  /**
   * The `MemConfirm` shape as it is encoded.
   *
   * @see {@link MemConfirm} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly id: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
    readonly finishedLate?: boolean
    readonly takeBack: O.Option<MemTakeBack.Encoded>
  }
}

/**
 * The in-memory outcome record.
 *
 * @see {@link MemOutcome.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class MemOutcome extends S.Opaque<MemOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    rowNumber: S.Finite,
    part: S.Finite,
    sku: S.String,
    name: S.String,
    outcome: OutcomeKind,
    reason: S.Union([S.String, OutcomeReason]),
    decidedBy: DecidedBy
  }).pipe($I.annotate("MemOutcome", { description: "The in-memory outcome record." }))
) {}
export declare namespace MemOutcome {
  /**
   * The `MemOutcome` shape as it is encoded.
   *
   * @see {@link MemOutcome} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly outcome: OutcomeKind.Encoded
    readonly reason: string | OutcomeReason.Encoded
    readonly decidedBy: DecidedBy.Encoded
  }
}

/**
 * The in-memory change record.
 *
 * @see {@link MemChange.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class MemChange extends S.Opaque<MemChange, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    confirm: ConfirmId,
    rowNumber: S.Finite,
    part: S.Finite,
    sku: S.String,
    change: Change,
    decidedByName: S.Option(S.String),
    createdAt: S.DateTimeUtc
  }).pipe($I.annotate("MemChange", { description: "The in-memory change record." }))
) {}
export declare namespace MemChange {
  /**
   * The `MemChange` shape as it is encoded.
   *
   * @see {@link MemChange} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly confirm: string
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly change: Change.Encoded
    readonly decidedByName: O.Option<string>
    readonly createdAt: DateTime.Utc
  }
}

// The copy of an item a confirm replaced, kept so a take-back can put it back.
/**
 * The in-memory replaced record.
 *
 * @see {@link MemReplaced.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class MemReplaced extends S.Opaque<MemReplaced, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    confirm: ConfirmId,
    itemId: ItemId,
    rowNumber: S.Finite,
    part: S.Finite,
    before: MemItem,
    revisionAfter: S.Finite,
    restored: S.Boolean
  }).pipe($I.annotate("MemReplaced", { description: "The in-memory replaced record." }))
) {}
export declare namespace MemReplaced {
  /**
   * The `MemReplaced` shape as it is encoded.
   *
   * @see {@link MemReplaced} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly confirm: string
    readonly itemId: string
    readonly rowNumber: number
    readonly part: number
    readonly before: MemItem.Encoded
    readonly revisionAfter: number
    readonly restored: boolean
  }
}

/**
 * The in-memory suggestion record.
 *
 * @see {@link MemSuggestion.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class MemSuggestion extends S.Opaque<MemSuggestion, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    suggestion: Suggestion
  }).pipe($I.annotate("MemSuggestion", { description: "The in-memory suggestion record." }))
) {}
export declare namespace MemSuggestion {
  /**
   * The `MemSuggestion` shape as it is encoded.
   *
   * @see {@link MemSuggestion} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly suggestion: Suggestion.Encoded
  }
}
