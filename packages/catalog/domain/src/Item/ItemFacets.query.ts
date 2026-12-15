/**
 * What the Items page's filters can offer, asked as a question of the catalog's model: each category, unit and
 * location the organization's items hold, read from the rows `ItemRows` writes. The one thing not to break: a member
 * reads only their own organization's values, taken from who is signed in.
 *
 * **Details**
 *
 * It answers the question `GET /items/facets` answers today, with the same answer.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { ItemFacets as ItemFacetsRead } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { ItemPages } from "./ItemPages.port.ts"
import { ItemRows } from "./ItemRows.projection.ts"

/**
 * What the Items page's filters can offer: each category, unit and location the organization's items hold
 *
 * @category models
 */
export class ItemFacets extends Domain.Query(
  "ItemFacets",
  {
    success: ItemFacetsRead,
    waitsFor: [ItemRows],
    middleware: [Session],
    rejects: [StorageUnavailable]
  },
  $I.named("ItemFacets", {
    description:
      "What the Items page's filters can offer: each category, unit and location the organization's items hold"
  })
) {}

/**
 * The handler of `ItemFacets`: the organization of whoever is signed in, then what its rows hold.
 *
 * @category layers
 */
export const ItemFacetsLive = ItemFacets.toLayer(
  Effect.gen(function* () {
    const pages = yield* ItemPages
    return Effect.fn("ItemFacets.read")(function* (): Effect.fn.Return<
      ItemFacetsRead,
      StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      return yield* pages.facets(OrganizationId.make(actor.organizationId))
    })
  })
)
