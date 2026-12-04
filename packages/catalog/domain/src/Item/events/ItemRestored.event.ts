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
import { Fields, Version } from "../ItemText.schema.ts"

/**
 * A take-back put back the record an import's replace had put aside
 *
 * **Details**
 *
 * A take-back put back what the import's replace had put aside: the record and the version from before it.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemRestored",
  {
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose replace was taken back" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record put back, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version put back: the one the replace found" }))
  },
  $I.named("ItemRestored", { description: "A take-back put back the record an import's replace had put aside" })
) {}

/**
 * Gives a stored item the event's record and version, keeping whose it is and who created it; any other state is
 * left as it was.
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Put back the previous version)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemRestored.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), fields: '{"sku":"BOLT"}', version: "v0" })
   * const after = evolve(event)(before)
   *
   * ItemState.guards.Stored(after) && after.version // => "v0"
   * ```
   */
  (e: Event): (s: ItemState.State) => ItemState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Put back the previous version)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Event, evolve } from "@inventory/catalog-domain/Item/events/ItemRestored.event"
   * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
   *
   * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
   * const event = Event.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), fields: '{"sku":"BOLT"}', version: "v0" })
   * const after = evolve(before, event)
   *
   * ItemState.guards.Stored(after) && after.version // => "v0"
   * ```
   */
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (s: ItemState.State, e: Event): ItemState.State =>
  ItemState.guards.Stored(s)
    ? ItemState.Stored.make({
        status: "Stored",
        organizationId: s.organizationId,
        createdBy: s.createdBy,
        fields: e.fields,
        version: e.version
      })
    : s
)
