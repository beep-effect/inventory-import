/**
 * The items an organization has, as its endpoint answers for them: the organization is always the actor's, never one
 * named in the request. An edit is the catalog's model's where the server runs one (`EditItem`, whose rows the Items
 * page reads), and the projection writes both the legacy item and the Activity line.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { ItemChanged, ItemNotFound } from "@inventory/catalog-contract/Catalog.contract"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ItemCommands } from "./ItemCommands.port.ts"
import { ItemStore } from "./ItemStore.port.ts"
import { EditOutcome } from "./values/EditOutcome.value.ts"

/** What the person is told when the item is not in their organization any more. */
const goneReason = "This item is not in your organization any more: the import that created it was taken back."

/**
 * What the endpoint of the items group does. Only an editor may change an item, and only one of their own
 * organization: the organization is always the actor's, never one named in the request.
 *
 * @category programs
 */
export const itemsEndpoints = Effect.gen(function* () {
  const items = yield* ItemStore
  // The catalog's model where the server runs one; without one an edit writes only what D1 holds.
  const commands = yield* Effect.serviceOption(ItemCommands)

  // D1 alone: the item by the id D1 gave it, on the revision the person saw.
  const inD1 = Effect.fn("items.editInD1")(function* (input: {
    readonly id: ItemId
    readonly actor: Member
    readonly payload: ItemEdit
  }): Effect.fn.Return<StoredItem, ItemChanged | ItemNotFound | StorageUnavailable> {
    const done = yield* items.edit(input.id, input.actor, input.payload)
    return yield* EditOutcome.match(done, {
      Edited: ({ item }) => Effect.succeed(item),
      Same: ({ item }) => Effect.succeed(item),
      Changed: ({ item }) =>
        Effect.fail(ItemChanged.make({ reason: `Someone changed ${item.sku} while you were editing it.`, item })),
      Missing: () => Effect.fail(ItemNotFound.make({ reason: goneReason }))
    })
  })

  // A person's change to one item. The same edit sent twice answers the item and writes nothing the second time.
  const edit = Effect.fn("items.edit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ItemId }
    readonly payload: ItemEdit
  }): Effect.fn.Return<StoredItem, Forbidden | ItemChanged | ItemNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    return yield* O.match(commands, {
      onNone: () => inD1({ id: params.id, actor, payload }),
      onSome: (model) => model.edit({ id: params.id, edit: payload, actor }).pipe(Effect.map(({ item }) => item))
    })
  })
  return { edit }
})
