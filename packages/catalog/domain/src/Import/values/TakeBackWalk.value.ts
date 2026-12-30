/**
 * What a take-back's walk of the items did: the items it removed and put back, the ones it kept because someone changed
 * them since, and the row each kept one came from. The saga that walks them (`TakeBackItems`) reports it,
 * `MarkItemsTakenBack` takes it and `ItemsTakenBack` records it, so the take-back's numbers are what the walk did. The
 * one thing not to break: a kept item is counted kept and named by its row, never counted removed or put back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { RowKey } from "../../values/RowKey.id.ts"

/**
 * An item the import created, or one it replaced, that someone changed since: the take-back kept it
 *
 * **Details**
 *
 * Why a take-back kept an item: one the import created, or one it replaced, that someone changed since the import
 * wrote it (or that is no longer stored), so the item answered `Kept`.
 *
 * @see {@link ItemKeptReason.Encoded} for the input alternatives `"CreatedChangedSince"` and `"ReplacedChangedSince"`
 * @category models
 */
export const ItemKeptReason = LiteralKit(["CreatedChangedSince", "ReplacedChangedSince"]).pipe(
  $I.annotate("ItemKeptReason", {
    description: "An item the import created, or one it replaced, that someone changed since: the take-back kept it"
  })
)
export type ItemKeptReason = typeof ItemKeptReason.Type
export declare namespace ItemKeptReason {
  /**
   * The `ItemKeptReason` shape as it is encoded.
   *
   * @see {@link ItemKeptReason} for the schema that distinguishes the cases `"CreatedChangedSince"` and `"ReplacedChangedSince"`
   * @category models
   */
  export type Encoded = "CreatedChangedSince" | "ReplacedChangedSince"
}

/**
 * An item a take-back kept because someone changed it since
 *
 * **Details**
 *
 * One item a take-back kept: the row of the file it came from, named as `CreateItems` names a row it skips ("row-7",
 * "row-8.2"), and why.
 *
 * @see {@link ItemKept.Encoded} for the `row` and `why` fields
 * @category models
 */
export class ItemKept extends S.Opaque<ItemKept, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowKey.annotateKey({ description: "The row of the file the kept item came from" }),
    why: ItemKeptReason.annotateKey({ description: "Whether the import created it or replaced it" })
  }).pipe($I.annotate("ItemKept", { description: "An item a take-back kept because someone changed it since" }))
) {}
export declare namespace ItemKept {
  /**
   * The `ItemKept` shape as it is encoded.
   *
   * @see {@link ItemKept} for the schema that checks the `row` and `why` fields
   * @category models
   */
  export interface Encoded {
    readonly row: RowKey.Encoded
    readonly why: ItemKeptReason.Encoded
  }
}

/**
 * What a take-back's walk of the items did
 *
 * **Details**
 *
 * `removed` and `kept` are the items the import's confirms created; `restored` and `keptReplaced` the replacements
 * they made. `keptRows` names each kept one, of either kind. `undoneRows` names the rows whose item was removed or
 * put back and whose stored outcome may be a later confirm's. It is left out of the stored record when there are none,
 * as in a record made before it was kept.
 *
 * @see {@link TakeBackWalk.Encoded} for fields such as `removed` and `restored`
 * @category models
 */
export class TakeBackWalk extends S.Opaque<TakeBackWalk, { readonly brand: unique symbol }>()(
  S.Struct({
    removed: S.Natural.annotateKey({ description: "Items the import created that the walk removed" }),
    restored: S.Natural.annotateKey({ description: "Replacements the walk put back as they were" }),
    kept: S.Natural.annotateKey({ description: "Items the import created that the walk kept, changed since" }),
    keptReplaced: S.Natural.annotateKey({ description: "Replacements the walk kept, the item changed since" }),
    keptRows: S.Array(ItemKept).annotateKey({ description: "The row of each item the walk kept, and why" }),
    undoneRows: S.Array(RowKey).pipe(
      S.annotateKey({
        description: "The rows whose write the walk undid and that a later confirm may have given another outcome"
      }),
      emptyWhenLeftOut({ empty: A.empty<RowKey>(), isEmpty: A.isReadonlyArrayEmpty })
    )
  }).pipe($I.annotate("TakeBackWalk", { description: "What a take-back's walk of the items did" }))
) {}
export declare namespace TakeBackWalk {
  /**
   * The `TakeBackWalk` shape as it is encoded.
   *
   * @see {@link TakeBackWalk} for the schema that checks fields such as `removed` and `restored`
   * @category models
   */
  export interface Encoded {
    readonly removed: number
    readonly restored: number
    readonly kept: number
    readonly keptReplaced: number
    readonly keptRows: ReadonlyArray<ItemKept.Encoded>
    readonly undoneRows?: ReadonlyArray<RowKey.Encoded>
  }
}
