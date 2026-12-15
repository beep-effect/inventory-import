/**
 * The items an organization has, as its endpoints answer for them: the organization is always the actor's, never one
 * named in the request. An edit is written to D1 and then told to the catalog's model, where the server runs one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { ItemChanged, ItemNotFound, ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemFacets, ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ImportStore } from "../Import/ImportStore.port.ts"
import { ItemCommands } from "./ItemCommands.port.ts"
import { ItemStore } from "./ItemStore.port.ts"
import { EditOutcome } from "./values/EditOutcome.value.ts"

/**
 * What each endpoint of the items group does. Any member may read them, and only their own organization's: the
 * organization is always the actor's, never one named in the request.
 *
 * @category programs
 */
export const itemsEndpoints = Effect.gen(function* () {
  const imports = yield* ImportStore
  const items = yield* ItemStore
  // An edit is told to the catalog's model where the server runs one; without one it writes only what D1 holds.
  const commands = yield* Effect.serviceOption(ItemCommands)
  const list = Effect.fn("items.list")(function* (): Effect.fn.Return<
    ReadonlyArray<StoredItem>,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    return yield* imports.items(actor.organizationId)
  })
  const page = Effect.fn("items.page")(function* ({
    query
  }: {
    readonly query: ItemQueryParams
  }): Effect.fn.Return<ItemPage, StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    return yield* items.page(
      ItemQuery.make({
        page: query.page,
        perPage: query.perPage,
        sorting: query.sort,
        filters: query.filters,
        joinOperator: query.joinOperator,
        search: query.search
      }),
      actor.organizationId
    )
  })
  const facets = Effect.fn("items.facets")(function* (): Effect.fn.Return<
    ItemFacets,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    return yield* items.facets(actor.organizationId)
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
    const done = yield* items.edit(params.id, actor, payload)
    return yield* EditOutcome.match(done, {
      // D1 holds the edit: the model is told after, and nothing it answers changes what the person is told.
      Edited: ({ item }) =>
        O.match(commands, {
          onNone: () => Effect.succeed(item),
          onSome: (model) => Effect.as(model.edited({ item, actor }), item)
        }),
      Same: ({ item }) => Effect.succeed(item),
      Changed: ({ item }) =>
        Effect.fail(
          ItemChanged.make({
            reason: `Someone changed ${item.sku} while you were editing it.`,
            item
          })
        ),
      Missing: () =>
        Effect.fail(
          ItemNotFound.make({
            reason: "This item is not in your organization any more: the import that created it was taken back."
          })
        )
    })
  })
  return { list, page, facets, edit }
})
