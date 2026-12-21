/**
 * The Items page's table, asked as a question of the catalog's model: one page of the organization's items, searched,
 * sorted and filtered, with how many items and pages they make in all, read from the rows `ItemRows` writes. The one
 * thing not to break: a member reads only their own organization's items, taken from who is signed in, never from the
 * input.
 *
 * **Details**
 *
 * It took the place of `GET /items/page`, adding the opaque version to every row. Older hosts can still
 * answer without it. Asked with an `EditItem` receipt as `atLeast`, it waits until
 * `ItemRows` has written that edit.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ItemPage, ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ItemPages } from "./ItemPages.port.ts"
import { ItemRows } from "./ItemRows.projection.ts"

/**
 * One page of the organization's items, searched, sorted and filtered, with the total and the page count
 *
 * **Details**
 *
 * Not paged by cursor: the Items page counts pages, so the page number is part of the input, as it is today.
 *
 * @category models
 */
export class ItemsPage extends Domain.Query(
  "ItemsPage",
  {
    input: ItemQuery.fields,
    // The port only produces ModelItemPage. Deployed hosts still return the original ItemPage.
    success: S.Union([ModelItemPage, ItemPage]),
    waitsFor: [ItemRows],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("ItemsPage", {
    description:
      "One page of the organization's items, searched, sorted and filtered, with the total and the page count"
  })
) {}

/**
 * The handler of `ItemsPage`: the organization of whoever is signed in, then the page of its rows.
 *
 * @category layers
 */
export const ItemsPageLive = ItemsPage.toLayer(
  Effect.gen(function* () {
    const pages = yield* ItemPages
    return Effect.fn("ItemsPage.read")(function* (input): Effect.fn.Return<
      ModelItemPage,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      return yield* pages.page({
        organizationId: OrganizationId.make(actor.organizationId),
        query: ItemQuery.make(input)
      })
    })
  })
)
