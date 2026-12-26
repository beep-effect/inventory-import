/**
 * `ItemOrigins` over the in-memory twins, which keep no record of the imports whose items the model is still writing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { ItemOriginsShape } from "./ItemOrigins.port.ts"
import { ItemOrigins } from "./ItemOrigins.port.ts"
import type { ItemOrigin } from "./values/ItemOrigin.value.ts"

/**
 * `ItemOrigins` that answers no item, so no confirm waits for the items of another import.
 *
 * @category layers
 */
export const ItemOriginsNone: Layer.Layer<ItemOrigins> = Layer.sync(ItemOrigins, () => {
  const heldImports: ItemOriginsShape["heldImports"] = () => Effect.succeed(A.empty<ItemOrigin>())
  return ItemOrigins.of({ heldImports })
})
