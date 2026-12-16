/**
 * What an item's command answers, from what it recorded.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"

import type * as ItemState from "./Item.state.ts"
import type { ItemEvent } from "./events/ItemEvent.union.ts"

/** An item command's reply: its outcome, read from the events it recorded on the item. */
type Reply<Outcome> = {
  (events: ReadonlyArray<ItemEvent>): (s: ItemState.State) => { readonly outcome: Outcome }
  (s: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome }
}

/**
 * The reply of an item command that records one event or none: `recorded` when it recorded an event, `kept` when it
 * recorded nothing.
 *
 * **Example** (Report an existing item when no create was recorded)
 *
 * ```ts
 * import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
 * import { replyOf } from "@inventory/catalog-domain/Item/ItemReply.rules"
 *
 * const reply = replyOf({ recorded: "Created", kept: "AlreadyThere" })
 * const before = ItemState.Stored.make({ organizationId: "org-1", createdBy: "ana", fields: '{"sku":"BOLT"}', version: "v1" })
 *
 * reply(before, []).outcome // => "AlreadyThere"
 * reply([])(before).outcome // => "AlreadyThere"
 * ```
 *
 * @category constructors
 */
export const replyOf = <Outcome extends string>({
  recorded,
  kept
}: {
  readonly recorded: Outcome
  readonly kept: Outcome
}): Reply<Outcome> =>
  dual(2, (_: ItemState.State, events: ReadonlyArray<ItemEvent>): { readonly outcome: Outcome } => ({
    outcome: A.isReadonlyArrayNonEmpty(events) ? recorded : kept
  }))
