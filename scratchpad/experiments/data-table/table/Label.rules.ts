/**
 * The label a column or an object type gets when nothing names it.
 *
 * @packageDocumentation
 */
import { pipe } from "effect/Function"
import * as Str from "effect/String"

// PROVISIONAL, not asked: where labels come from is deferred by the brief, to be asked when its step is reached. Until
// then it assumes a label is the field's name in sentence case, and a column's override may relabel it. A different
// source of labels replaces this one function.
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
