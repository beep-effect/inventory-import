/**
 * The actual writes and rows skipped while carrying out a confirmed plan.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { RowKey } from "../../values/RowKey.id.ts"

/**
 * The stored item changed, or another import had already created the item
 *
 * **Details**
 *
 * Why a planned item write did not change the catalog.
 *
 * @see {@link ItemWriteSkipReason.Encoded} for the input alternatives `"ChangedSince"` and `"AlreadyThere"`
 * @category models
 */
export const ItemWriteSkipReason = LiteralKit(["ChangedSince", "AlreadyThere"]).pipe(
  $I.annotate("ItemWriteSkipReason", {
    description: "The stored item changed, or another import had already created the item"
  })
)
export type ItemWriteSkipReason = typeof ItemWriteSkipReason.Type
export declare namespace ItemWriteSkipReason {
  /**
   * The `ItemWriteSkipReason` shape as it is encoded.
   *
   * @see {@link ItemWriteSkipReason} for the schema that distinguishes the cases `"ChangedSince"` and `"AlreadyThere"`
   * @category models
   */
  export type Encoded = "ChangedSince" | "AlreadyThere"
}

/**
 * A row skipped when a confirmed plan wrote its items
 *
 * **Details**
 *
 * A planned write whose outcome was different from the confirm's prediction.
 *
 * @see {@link ItemWriteSkip.Encoded} for the `row` and `why` fields
 * @category models
 */
export class ItemWriteSkip extends S.Opaque<ItemWriteSkip, { readonly brand: unique symbol }>()(
  S.Struct({ row: RowKey, why: ItemWriteSkipReason }).pipe(
    $I.annotate("ItemWriteSkip", {
      description: "A row skipped when a confirmed plan wrote its items"
    })
  )
) {}

export declare namespace ItemWriteSkip {
  /**
   * The `ItemWriteSkip` shape as it is encoded.
   *
   * @see {@link ItemWriteSkip} for the schema that checks the `row` and `why` fields
   * @category models
   */
  export interface Encoded {
    readonly row: RowKey.Encoded
    readonly why: ItemWriteSkipReason.Encoded
  }
}

/**
 * The actual writes and skipped rows of a confirmed plan
 *
 * **Details**
 *
 * The results required to finish a confirm and account for its changed outcomes.
 *
 * @see {@link ItemWriteTotals.Encoded} for fields such as `created` and `updated`
 * @category models
 */
export class ItemWriteTotals extends S.Opaque<ItemWriteTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Natural.annotateKey({ description: "The number of new items created" }),
    updated: S.Natural.annotateKey({ description: "The number of stored items replaced" }),
    skipped: S.Array(ItemWriteSkip).annotateKey({ description: "Each planned write that did not change the catalog" })
  }).pipe($I.annotate("ItemWriteTotals", { description: "The actual writes and skipped rows of a confirmed plan" }))
) {}

export declare namespace ItemWriteTotals {
  /**
   * The `ItemWriteTotals` shape as it is encoded.
   *
   * @see {@link ItemWriteTotals} for the schema that checks fields such as `created` and `updated`
   * @category models
   */
  export interface Encoded {
    readonly created: number
    readonly updated: number
    readonly skipped: ReadonlyArray<ItemWriteSkip.Encoded>
  }
}

/**
 * How many planned creates and replacements did not land.
 *
 * @category getters
 */
export const skippedWrites = (input: Pick<ItemWriteTotals, "skipped">) => {
  const alreadyThere = A.filter(input.skipped, (row) => row.why === "AlreadyThere").length
  return { alreadyThere, changedSince: input.skipped.length - alreadyThere }
}
