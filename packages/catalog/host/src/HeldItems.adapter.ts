/**
 * Reads the versions of imported items that a take-back can still remove or restore. These versions come
 * from the ItemRows projection's `itemRow` and `itemRowCopy` tables, which the item instances use to decide
 * whether to accept each command. The legacy take-back batch writes separate rows for the Items and Result pages.
 * Each query scopes its rows to the organization first.
 *
 * **Details**
 *
 * decision: 2026-11-29-move-3-which-tables-item-rows-writes
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import type { HeldItemsShape } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldByImport } from "@inventory/catalog-domain/Item/values/HeldByImport.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"

import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { heldItemRows } from "./internal/heldItemRows.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { storageRefused } from "./internal/storage.ts"

class ImportAsked extends S.Opaque<ImportAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: ItemRow.fields.organizationId, importId: ItemRow.fields.importId }).pipe(
    $I.annotate("ImportAsked", {
      description: "One organization and one of its imports, whose held items are read"
    })
  )
) {}

/**
 * `HeldItems` over the D1 binding.
 *
 * **Details**
 *
 * `created` is every `itemRow` the import's confirms created that is still stored, whoever changed it since; `replaced`
 * every `itemRowCopy` of the import with `restored = 0`, in the order the copies were written (`rowid`). A copy whose
 * item is no longer stored is still read, and its restore answers `Kept`.
 *
 * **Gotchas**
 *
 * It never fails: a read that cannot be made dies, and the walk's step runs again. It reads what
 * `ItemRows` last wrote, so the walk waits for that projection where it must (`ItemRows.caughtUp`).
 *
 * @category layers
 */
export const HeldItemsD1: Layer.Layer<HeldItems, never, D1Client.D1Client> = Layer.effect(
  HeldItems,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    const findCreated = SqlSchema.findAll({
      Request: ImportAsked,
      Result: heldItemRows.created,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({
              item: itemRow.item,
              organizationId: itemRow.organizationId,
              createdBy: itemRow.createdBy,
              importId: itemRow.importId,
              confirm: itemRow.confirm,
              sourceRow: itemRow.sourceRow,
              sourcePart: itemRow.sourcePart,
              fields: itemRow.fields,
              version: itemRow.version
            })
            .from(itemRow)
            .where(and(eq(itemRow.organizationId, organizationId), eq(itemRow.importId, importId)))
        )
    })

    const findCopies = SqlSchema.findAll({
      Request: ImportAsked,
      Result: heldItemRows.copy,
      execute: ({ organizationId, importId }) =>
        query((db) =>
          db
            .select({
              item: itemRowCopy.item,
              importId: itemRowCopy.importId,
              confirm: itemRowCopy.confirm,
              replacedById: itemRowCopy.replacedById,
              fields: itemRowCopy.fields,
              version: itemRowCopy.version,
              replacedBy: itemRowCopy.replacedBy
            })
            .from(itemRowCopy)
            .where(
              and(
                eq(itemRowCopy.organizationId, organizationId),
                eq(itemRowCopy.importId, importId),
                eq(itemRowCopy.restored, 0)
              )
            )
            // The order the copies were written in: SQLite's rowid, which no column declares.
            .orderBy(sql`rowid`)
        )
    })

    const ofImport: HeldItemsShape["ofImport"] = Effect.fn("HeldItems.ofImport")(
      function* (
        key: Parameters<HeldItemsShape["ofImport"]>[0]
      ): Effect.fn.Return<HeldByImport, S.SchemaError | D1Error> {
        const asked = ImportAsked.make(key)
        const created = yield* findCreated(asked)
        const replaced = yield* findCopies(asked)
        return HeldByImport.make({ created, replaced })
      },
      storageRefused({ step: "HeldItems.ofImport", during: "Read" })
    )

    return HeldItems.of({ ofImport })
  })
).pipe(Layer.provide(Drizzle.layer))
