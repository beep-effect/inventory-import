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

/** Why a planned item write did not change the catalog. */
export const ItemWriteSkipReason = LiteralKit(["changedSince", "alreadyThere"]).pipe($I.annotate("ItemWriteSkipReason", {
  description: "The stored item changed, or another import had already created the item"
}))
/** The skip reason on the event. */
export type ItemWriteSkipReason = typeof ItemWriteSkipReason.Type
/** A skip reason on the wire. */
export declare namespace ItemWriteSkipReason {
  export type Encoded = "changedSince" | "alreadyThere"
}

/** A planned write whose outcome was different from the confirm's prediction. */
export class ItemWriteSkip extends S.Opaque<ItemWriteSkip, { readonly brand: unique symbol }>()(
  S.Struct({ row: RowKey, why: ItemWriteSkipReason }).pipe($I.annotate("ItemWriteSkip", {
    description: "A row skipped when a confirmed plan wrote its items"
  }))
) {}

/** The skipped row and its reason code on the wire. */
export declare namespace ItemWriteSkip {
  export interface Encoded {
    readonly row: RowKey.Encoded
    readonly why: ItemWriteSkipReason.Encoded
  }
}

/** The results required to finish a confirm and account for its changed outcomes. */
export class ItemWriteTotals extends S.Opaque<ItemWriteTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Natural.annotateKey({ description: "The number of new items created" }),
    updated: S.Natural.annotateKey({ description: "The number of stored items replaced" }),
    skipped: S.Array(ItemWriteSkip).annotateKey({ description: "Each planned write that did not change the catalog" })
  }).pipe($I.annotate("ItemWriteTotals", { description: "The actual writes and skipped rows of a confirmed plan" }))
) {}

/** Item-write completion as stored on the event. */
export declare namespace ItemWriteTotals {
  export interface Encoded {
    readonly created: number
    readonly updated: number
    readonly skipped: ReadonlyArray<ItemWriteSkip.Encoded>
  }
}

/** How many planned creates and replacements did not land. */
export const skippedWrites = (input: Pick<ItemWriteTotals, "skipped">) => {
  const alreadyThere = A.filter(input.skipped, (row) => row.why === "alreadyThere").length
  return { alreadyThere, changedSince: input.skipped.length - alreadyThere }
}
