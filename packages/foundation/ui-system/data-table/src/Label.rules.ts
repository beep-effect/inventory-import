/**
 * The label a column or an object type gets when nothing names it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Str from "effect/String"

import { readLowerCased } from "./Text.rules.ts"

// A label made from a field's name is the name in sentence case; a field's title is shown as written and never passes
// through here (the decision "a fields title is shown as written": "SKU" stays
// "SKU"). A column's override may relabel either.
/**
 * A name in sentence case: `quantityOnHand` gives "Quantity on hand", `sku` gives "Sku", `StoredItem` gives
 * "Stored item".
 *
 * **Example** (Label a field by its name)
 *
 * ```ts
 * import { defaultLabel } from "@inventory/data-table/Label.rules"
 *
 * const labels = [defaultLabel("quantityOnHand"), defaultLabel("sku"), defaultLabel("StoredItem")]
 * labels // => ["Quantity on hand", "Sku", "Stored item"]
 * ```
 *
 * @category formatting
 */
export const defaultLabel = (name: string): string => {
  const spaced = Str.replace(name, /([a-z0-9])([A-Z])/g, "$1 $2")
  return O.match(readLowerCased(spaced), { onNone: () => Str.capitalize(spaced), onSome: Str.capitalize })
}
