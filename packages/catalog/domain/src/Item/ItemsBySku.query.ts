/**
 * Every item of the organization, by SKU, a page at a time, asked as a question of the catalog's model and read from
 * the rows `ItemRows` writes. It takes the place of `GET /items`. The one thing not to break: a member reads only
 * their own organization's items, taken from who is signed in.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ItemPages } from "./ItemPages.port.ts"
import { ItemRows } from "./ItemRows.projection.ts"

/**
 * Every item of the organization, by SKU, a page at a time
 *
 * **Details**
 *
 * The cursor is the last SKU of the page before: the next page starts after it.
 *
 * @category models
 */
export class ItemsBySku extends Domain.Query(
  "ItemsBySku",
  {
    success: StoredItem,
    paged: true,
    waitsFor: [ItemRows],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("ItemsBySku", { description: "Every item of the organization, by SKU, a page at a time" })
) {}

/**
 * The handler of `ItemsBySku`: the organization of whoever is signed in, then one more item than the page holds, which
 * tells whether another page follows.
 *
 * @category layers
 */
export const ItemsBySkuLive = ItemsBySku.toLayer(
  Effect.gen(function* () {
    const pages = yield* ItemPages
    return Effect.fn("ItemsBySku.read")(function* (
      _input,
      { after, take }
    ): Effect.fn.Return<Domain.Query.Page<StoredItem>, StorageUnavailable, CurrentActor> {
      const actor = yield* CurrentActor
      const found = yield* pages.bySku({
        organizationId: OrganizationId.make(actor.organizationId),
        after: O.fromUndefinedOr(after),
        take: take + 1
      })
      const entries = A.take(found, take)
      const last = A.last(entries)
      return { entries, cursor: found.length > take && O.isSome(last) ? last.value.sku : null }
    })
  }),
  { take: { default: 50, max: 500 } }
)
