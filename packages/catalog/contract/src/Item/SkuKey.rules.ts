/**
 * THE KEY A SKU IS COMPARED BY. Two rows are one item when their SKUs give the same key, in the file check and in the
 * database's unique index. The key is never shown to the person as a fix: the SKU they typed is what is stored and
 * shown. Its clean-up stays in code, on the defaults law's `exemptions`: every caller is pure
 * code that needs the key at once, and a schema transformation would need `S.decodeSync`, which the type-check refuses.
 *
 * **Details**
 *
 * decision: 2026-11-23-compute-the-sku-key-in-a-pure-rule
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

/**
 * The form of a SKU used to decide whether two rows are the same item: no spaces, upper case. "One item per SKU"
 * must hold for `blt-0042 ` and `BLT-0042`, so both the file check and the database's unique index compare this key,
 * never the text as typed.
 *
 * **Example** (Normalizing a SKU for matching)
 *
 * ```ts
 * import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
 *
 * skuKey({ sku: "blt-0042 " }) // => "BLT-0042"
 * ```
 *
 * @category converting
 */
export const skuKey = (input: { readonly sku: string }): string => Str.toUpperCase(Str.replace(/\s+/g, "")(input.sku))
