/**
 * The label a column or an object type gets when nothing names it.
 *
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as Str from "effect/String"

// A label made from a field's name is the name in sentence case; a field's title is shown as written and never passes
// through here (explorations/data-table/decisions/2026-12-04-a-fields-title-is-shown-as-written.md: "SKU" stays
// "SKU"). A column's override may relabel either.
/**
 * A name in sentence case: `quantityOnHand` gives "Quantity on hand", `sku` gives "Sku", `StoredItem` gives
 * "Stored item".
 *
 * **Example** (Label a field by its name)
 *
 * ```ts import.meta.vitest name="Label a field by its name"
 * import { defaultLabel } from "./Label.rules.ts"
 *
 * const labels = [defaultLabel("quantityOnHand"), defaultLabel("sku"), defaultLabel("StoredItem")]
 * labels // => ["Quantity on hand", "Sku", "Stored item"]
 * ```
 *
 * @category formatting
 */
export const defaultLabel = (name: string): string =>
  pipe(name, Str.replace(/([a-z0-9])([A-Z])/g, "$1 $2"), Str.toLowerCase, Str.capitalize)
