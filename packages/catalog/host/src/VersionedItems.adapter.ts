/**
 * `VersionedItems` on D1: the rows `ItemRows` keeps of the items under the SKU keys asked. An item's instance in the
 * model is its organization's id and its SKU's key with a `/` between, which is the `item` column of `itemRow`. The one
 * thing not to break: the values and the version are read from one row, so an edit is never read in one of them alone.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { VersionedItemsShape } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
import { OrganizationId } from "@inventory/kernel/Ids"

import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import { StoredItemFromItemRow, itemOfRow, itemRowSelection, rowsUnderKeys } from "./internal/itemRowReads.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

class VersionedAsked extends S.Opaque<VersionedAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the items are of" })),
    keys: piece(S.String).pipe(S.annotateKey({ description: "One piece of the SKU keys asked, as one bound value" }))
  }).pipe(
    $I.annotate("VersionedAsked", {
      description: "One organization and one piece of the SKU keys whose items are read"
    })
  )
) {}

// Every row holds its version, so every item read has one.
const versionedOf = (row: ItemPageRow): VersionedItem =>
  VersionedItem.make({ stored: itemOfRow(row), version: O.some(row.version) })

/** The most keys one read names: each piece is one bound value json_each reads, so D1's bound-parameter limit holds. */
const mostAsked = 5_000

/**
 * `VersionedItems` on D1.
 *
 * @category layers
 */
export const VersionedItemsD1: Layer.Layer<VersionedItems, never, D1Client.D1Client | D1> = Layer.effect(
  VersionedItems,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findVersioned = SqlSchema.findAll({
      Request: VersionedAsked,
      Result: StoredItemFromItemRow,
      execute: ({ organizationId, keys }) =>
        query((db) =>
          db
            .select(itemRowSelection)
            .from(itemRow)
            .where(rowsUnderKeys({ org: organizationId, keys }))
        )
    })

    const among: VersionedItemsShape["among"] = Effect.fn("VersionedItems.among")(
      function* ({ organizationId, keys }): Effect.fn.Return<ReadonlyArray<VersionedItem>, S.SchemaError | D1Error> {
        const pieces = yield* jsonPieces(A.dedupe(keys), { of: S.String, most: mostAsked })
        const found = yield* Effect.forEach(
          pieces,
          (asked) => findVersioned(VersionedAsked.make({ organizationId, keys: asked })),
          { concurrency: 1 }
        )
        return A.map(A.flatten(found), versionedOf)
      },
      storageRefused({ step: "VersionedItems.among", during: "Read" })
    )

    return VersionedItems.of({ among })
  })
).pipe(Layer.provide(Drizzle.layer))
