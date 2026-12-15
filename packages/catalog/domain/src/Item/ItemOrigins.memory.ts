/**
 * `ItemOrigins` where no record of an item is kept beside the model's own rows: the in-memory app, whose uploads the
 * model does not record, so every item it stores is of an import the model has no record of.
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
 * `ItemOrigins` that answers no item: none was stored by an import the model holds.
 *
 * @category layers
 */
export const ItemOriginsNone: Layer.Layer<ItemOrigins> = Layer.sync(ItemOrigins, () => {
  const heldImports: ItemOriginsShape["heldImports"] = () => Effect.succeed(A.empty<ItemOrigin>())
  return ItemOrigins.of({ heldImports })
})
