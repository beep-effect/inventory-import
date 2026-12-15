/**
 * Decoders for the item projection and the copies available to a take-back.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"

import { itemRow } from "../ItemRow.table.ts"
import { $I } from "./identity.ts"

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
    version: ItemRow.fields.version,
    aisle: ItemRow.fields.aisle
  }).pipe(
    $I.annotate("CreatedRow", {
      description: "An item's row as itemRow stores it: its origin under the table's column names"
    })
  )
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
  }).pipe($I.annotate("CopyRow", { description: "A copy as itemRowCopy stores it, one not put back" }))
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
  $I.annotate("ItemRowFromCreated", { description: "An itemRow row read as the item row it holds" })
)

const ReplacedCopyFromRow = CopyRow.pipe(
  S.decodeTo(S.toType(ReplacedCopy), {
    decode: SchemaGetter.transform(({ replacedById, ...copy }) =>
      ReplacedCopy.make({ ...copy, by: replacedById, restored: false })
    ),
    encode: SchemaGetter.forbidden(() => "A copy is written by the ItemRows projection, never back into a read row")
  }),
  $I.annotate("ReplacedCopyFromRow", { description: "An itemRowCopy row not put back, read as its copy" })
)

/**
 * The fields selected when reading an item's row.
 *
 * @category constants
 */
export const createdFields = CreatedRow.fields

/**
 * The fields selected when reading a replaced copy.
 *
 * @category constants
 */
export const copyFields = CopyRow.fields

/**
 * Stored rows read by HeldItems.
 *
 * @category constants
 */
export const heldItemRows = { created: ItemRowFromCreated, copy: ReplacedCopyFromRow }

/**
 * The `itemRow` columns an item's row is read from, under the names `heldItemRows.created` decodes.
 *
 * @category constants
 */
export const createdColumns = {
  item: itemRow.item,
  organizationId: itemRow.organizationId,
  createdBy: itemRow.createdBy,
  importId: itemRow.importId,
  confirm: itemRow.confirm,
  sourceRow: itemRow.sourceRow,
  sourcePart: itemRow.sourcePart,
  fields: itemRow.fields,
  version: itemRow.version,
  aisle: itemRow.aisle
}
