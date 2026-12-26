/**
 * Where a confirm reads which import stored an item it would write that the model has no row of yet: on D1 the `item`
 * row of the item's SKU, of an import the model holds, while `ItemRows` holds no row of it. Read as a namespace named
 * `ItemOrigins`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { ItemInstance } from "./values/ItemInstance.value.ts"
import type { ItemOrigin } from "./values/ItemOrigin.value.ts"

/**
 * What `ItemOrigins` does.
 *
 * @category services
 */
export interface ItemOriginsShape {
  /**
   * Of `items` in the organization, the ones `ItemRows` holds no row of whose stored record an import the model holds
   * stored, each with that import. An item stored before the model is not answered.
   */
  readonly heldImports: (asked: {
    readonly organizationId: string
    readonly items: ReadonlyArray<ItemInstance>
  }) => Effect.Effect<ReadonlyArray<ItemOrigin>, StorageUnavailable>
}

/**
 * Which import the model holds stored an item the model has no row of yet.
 *
 * **Details**
 *
 * A confirm that names such an item, as one to replace or as a new one, asks the model whether that import's items are
 * still being written, and is refused while they are. A new item nobody stored is not answered; an item stored before the model, of an import the model has no record of, is never
 * answered, and its replacement goes on as before.
 *
 * decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
 * decision: 2026-12-26-a-confirm-waits-for-new-items-still-being-written-too
 *
 * @category services
 */
export class ItemOrigins extends Context.Service<ItemOrigins, ItemOriginsShape>()($I.id("ItemOrigins")) {}
