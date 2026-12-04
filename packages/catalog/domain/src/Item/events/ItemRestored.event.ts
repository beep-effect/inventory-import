/**
 * One event of the item, and what it makes of an item.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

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
  { description: "A take-back put back the record an import's replace had put aside" }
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
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Item/events/ItemRestored.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(e)(s)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (e: Event): (s: ItemState.State) => ItemState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Item/events/ItemRestored.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(s, e)
   *
   * typeof apply
   * // => "function"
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
