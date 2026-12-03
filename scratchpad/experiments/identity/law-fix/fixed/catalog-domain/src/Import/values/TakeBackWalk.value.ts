/**
 * What a take-back's walk of the items did: the items it removed and put back, the ones it kept because someone
 * changed them since, and the row each kept one came from. The saga that walks them (`TakeBackItems`) reports it,
 * `MarkItemsTakenBack` takes it and `ItemsTakenBack` records it, so the take-back's numbers are what the walk did
 * (Benjamin, 2026-11-30). The one thing not to break: a kept item is counted kept and named by its row, never counted
 * removed or put back.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { RowKey } from "../../values/RowKey.id.ts"

/**
 * Why a take-back kept an item: one the import created, or one it replaced, that someone changed since the import
 * wrote it (or that is no longer stored), so the item answered `Kept`.
 *
 * @category models
 * @since 0.0.0
 */
export const ItemKeptReason = LiteralKit(["createdChangedSince", "replacedChangedSince"]).pipe($I.annotate("ItemKeptReason", {
  description: "An item the import created, or one it replaced, that someone changed since: the take-back kept it"
}))
/**
 * The decoded value of `ItemKeptReason`.
 *
 * @category models
 * @since 0.0.0
 */
export type ItemKeptReason = typeof ItemKeptReason.Type
/**
 * The encoded side of `ItemKeptReason`: the same words.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemKeptReason {
  export type Encoded = "createdChangedSince" | "replacedChangedSince"
}

/**
 * One item a take-back kept: the row of the file it came from, named as `CreateItems` names a row it skips ("row-7",
 * "row-8.2"), and why.
 *
 * @category models
 * @since 0.0.0
 */
export class ItemKept extends S.Opaque<ItemKept, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowKey.annotateKey({ description: "The row of the file the kept item came from" }),
    why: ItemKeptReason.annotateKey({ description: "Whether the import created it or replaced it" })
  }).pipe($I.annotate("ItemKept", { description: "An item a take-back kept because someone changed it since" }))
) {}
/**
 * The encoded side of `ItemKept`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace ItemKept {
  export interface Encoded {
    readonly row: RowKey.Encoded
    readonly why: ItemKeptReason.Encoded
  }
}

/**
 * **Details**
 *
 * `removed` and `kept` are the items the import's confirms created; `restored` and `keptReplaced` the replacements
 * they made. `keptRows` names each kept one, of either kind.
 *
 * @category models
 * @since 0.0.0
 */
export class TakeBackWalk extends S.Opaque<TakeBackWalk, { readonly brand: unique symbol }>()(
  S.Struct({
    removed: S.Natural.annotateKey({ description: "Items the import created that the walk removed" }),
    restored: S.Natural.annotateKey({ description: "Replacements the walk put back as they were" }),
    kept: S.Natural.annotateKey({ description: "Items the import created that the walk kept, changed since" }),
    keptReplaced: S.Natural.annotateKey({ description: "Replacements the walk kept, the item changed since" }),
    keptRows: S.Array(ItemKept).annotateKey({ description: "The row of each item the walk kept, and why" })
  }).pipe($I.annotate("TakeBackWalk", { description: "What a take-back's walk of the items did" }))
) {}
/**
 * The encoded side of `TakeBackWalk`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace TakeBackWalk {
  export interface Encoded {
    readonly removed: number
    readonly restored: number
    readonly kept: number
    readonly keptReplaced: number
    readonly keptRows: ReadonlyArray<ItemKept.Encoded>
  }
}
