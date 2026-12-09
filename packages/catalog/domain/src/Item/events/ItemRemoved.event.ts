/**
 * One event of the item, and what it makes of an item.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import * as ItemState from "../Item.state.ts"

/**
 * A take-back removed the item its import had created
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemRemoved",
  { importId: ImportKey.pipe(S.annotateKey({ description: "The import whose create was taken back" })) },
  $I.named("ItemRemoved", { description: "A take-back removed the item its import had created" })
) {}

/**
 * Makes a stored item a removed one of the same organization; any other state is left as it was.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the organization on a removed item)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = evolve(event)(before)
   *
   * ItemState.guards.Removed(after) && after.organizationId // => "org-1"
   * ```
   */
  (e: Event): (s: ItemState.State) => ItemState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the organization on a removed item)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55") })
   * const after = evolve(before, event)
   *
   * ItemState.guards.Removed(after) && after.organizationId // => "org-1"
   * ```
   */
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (s: ItemState.State, _event: Event): ItemState.State =>
  ItemState.guards.Stored(s) ? ItemState.Removed.make({ status: "Removed", organizationId: s.organizationId }) : s
)
