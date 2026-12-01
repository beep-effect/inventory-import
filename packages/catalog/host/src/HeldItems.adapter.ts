/**
 * `HeldItems` on D1: what an import's confirms wrote that a take-back can still reach, read from the tables the
 * `ItemRows` projection writes (`itemRow` and `itemRowCopy`, `0011_item_rows.sql`), never today's `item` or
 * `importReplaced`. Those are the rows of the `Item` instances the walk sends its removals and restores to, so the
 * versions read here are the ones each item decides on; the legacy take-back batch keeps writing `item` and
 * `importReplaced` for the Items page and the Result step until move 4 (decision of 2026-11-29, "Own tables until move
 * 4"), and never touches these. Every statement names the organization first.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { HeldItemsShape } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldByImport } from "@inventory/catalog-domain/Item/values/HeldByImport.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"

import { storageRefused } from "./internal/storage.ts"

class ImportAsked extends S.Opaque<ImportAsked, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: ItemRow.fields.organizationId, importId: ItemRow.fields.importId }).annotate({
    description: "One organization and one of its imports, whose held items are read"
  })
) {}

class CreatedRow extends S.Opaque<CreatedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemRow.fields.item,
    organizationId: ItemRow.fields.organizationId,
    createdBy: ItemRow.fields.createdBy,
    importId: ItemRow.fields.importId,
    confirm: ItemRow.fields.confirm,
    sourceRow: ItemRow.fields.row,
    sourcePart: ItemRow.fields.part,
    fields: ItemRow.fields.fields,
    version: ItemRow.fields.version
  }).annotate({ description: "An item's row as itemRow stores it: its origin under the table's column names" })
) {}

class CopyRow extends S.Opaque<CopyRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ReplacedCopy.fields.item,
    importId: ReplacedCopy.fields.importId,
    confirm: ReplacedCopy.fields.confirm,
    replacedById: ReplacedCopy.fields.by,
    fields: ReplacedCopy.fields.fields,
    version: ReplacedCopy.fields.version,
    replacedBy: ReplacedCopy.fields.replacedBy
  }).annotate({ description: "A copy as itemRowCopy stores it, one not put back" })
) {}

const ItemRowFromCreated = CreatedRow.pipe(
  S.decodeTo(S.toType(ItemRow), {
    decode: SchemaGetter.transform(({ sourceRow, sourcePart, ...row }) =>
      ItemRow.make({ ...row, row: sourceRow, part: sourcePart })
    ),
    encode: SchemaGetter.forbidden(
      () => "An item row is written by the ItemRows projection, never back into a read row"
    )
  }),
  S.annotate({ identifier: "ItemRowFromCreated", description: "An itemRow row read as the item row it holds" })
)

const ReplacedCopyFromRow = CopyRow.pipe(
  S.decodeTo(S.toType(ReplacedCopy), {
    decode: SchemaGetter.transform(({ replacedById, ...copy }) =>
      ReplacedCopy.make({ ...copy, by: replacedById, restored: false })
    ),
    encode: SchemaGetter.forbidden(() => "A copy is written by the ItemRows projection, never back into a read row")
  }),
  S.annotate({ identifier: "ReplacedCopyFromRow", description: "An itemRowCopy row not put back, read as its copy" })
)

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
 * It never fails: a read that cannot be made dies, and the walk's step runs again (decision 19). It reads what
 * `ItemRows` last wrote, so the walk waits for that projection where it must (`ItemRows.caughtUp`).
 *
 * @category layers
 * @since 0.0.0
 */
export const HeldItemsD1: Layer.Layer<HeldItems, never, SqlClient.SqlClient> = Layer.effect(
  HeldItems,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    const findCreated = SqlSchema.findAll({
      Request: ImportAsked,
      Result: ItemRowFromCreated,
      execute: ({ organizationId, importId }) => sql`SELECT item, organizationId, createdBy, importId, confirm,
        sourceRow, sourcePart, fields, version
        FROM itemRow WHERE organizationId = ${organizationId} AND importId = ${importId}`
    })

    const findCopies = SqlSchema.findAll({
      Request: ImportAsked,
      Result: ReplacedCopyFromRow,
      execute: ({ organizationId, importId }) => sql`SELECT item, importId, confirm, replacedById, fields, version,
        replacedBy
        FROM itemRowCopy WHERE organizationId = ${organizationId} AND importId = ${importId} AND restored = 0
        ORDER BY rowid`
    })

    const ofImport: HeldItemsShape["ofImport"] = Effect.fn("HeldItems.ofImport")(
      function* (
        key: Parameters<HeldItemsShape["ofImport"]>[0]
      ): Effect.fn.Return<HeldByImport, S.SchemaError | SqlError.SqlError> {
        const asked = ImportAsked.make(key)
        const created = yield* findCreated(asked)
        const replaced = yield* findCopies(asked)
        return HeldByImport.make({ created, replaced })
      },
      storageRefused({ step: "HeldItems.ofImport", during: "read" })
    )

    return HeldItems.of({ ofImport })
  })
)
