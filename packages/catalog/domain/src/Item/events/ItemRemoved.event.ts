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

/**
 * A take-back removed the item its import had created
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemRemoved",
  { importId: ImportKey.pipe(S.annotateKey({ description: "The import whose create was taken back" })) },
  { description: "A take-back removed the item its import had created" }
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
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { evolve } from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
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
   * import { evolve } from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
   *
   * const apply = (s: Parameters<typeof evolve>[0], e: Parameters<typeof evolve>[1]) => evolve(s, e)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (s: ItemState.State, _: Event): ItemState.State =>
  ItemState.guards.Stored(s) ? ItemState.Removed.make({ status: "Removed", organizationId: s.organizationId }) : s
)
