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
 * A take-back removed the item its import had created.
 *
 * @category models
 * @since 0.0.0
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
 * @since 0.0.0
 */
export const evolve: {
  (e: Event): (s: ItemState.State) => ItemState.State
  (s: ItemState.State, e: Event): ItemState.State
} = dual(2, (s: ItemState.State, _: Event): ItemState.State =>
  ItemState.guards.Stored(s) ? ItemState.Removed.make({ status: "Removed", organizationId: s.organizationId }) : s
)
