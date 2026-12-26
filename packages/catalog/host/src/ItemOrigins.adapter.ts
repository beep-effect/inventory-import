/**
 * `ItemOrigins` on D1: the `item` rows of the items asked whose import the model holds (a row of `importDraftFact`,
 * which `DraftRows` writes for every import the model holds, from its staging on) while `ItemRows` holds no row of
 * them, read with that import. An item's instance in the model is its organization's id and its SKU's key with a `/`
 * between, which is the `item` column of `itemRow`. The one thing not to break: an item stored before the model, of an
 * import the model has no record of, is never read here, so a confirm that replaces it is not refused.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import type { ItemOriginsShape } from "@inventory/catalog-domain/Item/ItemOrigins.port"
import { ItemOrigins } from "@inventory/catalog-domain/Item/ItemOrigins.port"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemOrigin } from "@inventory/catalog-domain/Item/values/ItemOrigin.value"

import { importDraftFact } from "./ImportDraftFact.table.ts"
import { item } from "./Item.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import { jsonPieces, piece } from "./internal/pieces.ts"
import { storageRefused } from "./internal/storage.ts"

class OriginsAsked extends S.Opaque<OriginsAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.String.pipe(S.annotateKey({ description: "The organization the items are of" })),
    items: piece(ItemInstance).pipe(S.annotateKey({ description: "One piece of the items asked, as one bound value" }))
  }).pipe(
    $I.annotate("OriginsAsked", { description: "One organization and one piece of the items whose imports are read" })
  )
) {}

/**
 * The most items one read names: each piece is one bound value json_each reads, so D1's bound-parameter limit holds. A
 * confirm asks about every item of its file, and few of them are answered, so a piece is long: 50,000 are ten reads.
 */
const mostAsked = 5000

// The item's instance as the model keys it.
const instance: SQL<string> = sql<string>`${item.organizationId} || '/' || ${item.skuKey}`

// The SKU keys of the items asked of the organization. The stored items are found by them, through the unique index on
// the organization and the key: compared as whole instances, each piece would read every item the organization has.
const keysAsked = ({ organizationId, items }: { readonly organizationId: string; readonly items: string }): SQL =>
  sql`(SELECT substr(value, length(${organizationId}) + 2) FROM json_each(${items})
    WHERE substr(value, 1, length(${organizationId}) + 1) = ${organizationId} || '/')`

// True while the model holds the item's import and `ItemRows` holds no row of the item.
const heldAndUnwritten: SQL = sql`EXISTS (SELECT 1 FROM ${importDraftFact}
  WHERE ${importDraftFact.organizationId} = ${item.organizationId}
    AND ${importDraftFact.importId} = ${item.importId})
  AND NOT EXISTS (SELECT 1 FROM ${itemRow}
  WHERE ${itemRow.organizationId} = ${item.organizationId}
    AND ${itemRow.item} = ${item.organizationId} || '/' || ${item.skuKey})`

/**
 * `ItemOrigins` on D1.
 *
 * @category layers
 */
export const ItemOriginsD1: Layer.Layer<ItemOrigins, never, D1Client.D1Client | D1> = Layer.effect(
  ItemOrigins,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findOrigins = SqlSchema.findAll({
      Request: OriginsAsked,
      Result: ItemOrigin,
      execute: ({ organizationId, items }) =>
        query((db) =>
          db
            .select({ item: instance.as("item"), importId: item.importId })
            .from(item)
            .where(
              sql`${item.organizationId} = ${organizationId}
                AND ${item.skuKey} IN ${keysAsked({ organizationId, items })}
                AND ${heldAndUnwritten}`
            )
            .orderBy(item.skuKey)
        )
    })

    const heldImports: ItemOriginsShape["heldImports"] = Effect.fn("ItemOrigins.heldImports")(
      function* ({ organizationId, items }): Effect.fn.Return<ReadonlyArray<ItemOrigin>, S.SchemaError | D1Error> {
        const pieces = yield* jsonPieces(A.dedupe(items), { of: ItemInstance, most: mostAsked })
        const found = yield* Effect.forEach(
          pieces,
          (asked) => findOrigins(OriginsAsked.make({ organizationId, items: asked })),
          { concurrency: 1 }
        )
        return A.flatten(found)
      },
      storageRefused({ step: "ItemOrigins.heldImports", during: "Read" })
    )

    return ItemOrigins.of({ heldImports })
  })
).pipe(Layer.provide(Drizzle.layer))
