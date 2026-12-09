/**
 * The label a column or an object type gets when nothing names it.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

const readLabel = S.decodeResult(
  S.String.pipe(
    S.decodeTo(S.String, {
      decode: SchemaGetter.transform(Str.replace(/([a-z0-9])([A-Z])/g, "$1 $2")).pipe(
        SchemaGetter.compose(SchemaGetter.toLowerCase()),
        SchemaGetter.compose(SchemaGetter.capitalize())
      ),
      encode: SchemaGetter.forbiddenEncoding
    })
  )
)

// A generated label uses sentence case. A declared title preserves its spelling and capitalization, including SKU.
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
  Result.match(readLabel(name), { onSuccess: identity, onFailure: () => name })
