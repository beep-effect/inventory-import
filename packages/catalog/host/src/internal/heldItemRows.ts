/**
 * Decoders for the item projection and the copies available to a take-back.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { HeldCreate } from "@inventory/catalog-domain/Item/values/HeldCreate.value"
import { HeldReplace } from "@inventory/catalog-domain/Item/values/HeldReplace.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import { ReplacedCopy } from "@inventory/catalog-domain/Item/values/ReplacedCopy.value"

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

class CreateRow extends S.Opaque<CreateRow, { readonly brand: unique symbol }>()(
  S.Struct({
    item: CreatedRow.fields.item,
    confirm: CreatedRow.fields.confirm,
    sourceRow: CreatedRow.fields.sourceRow,
    sourcePart: CreatedRow.fields.sourcePart
  }).pipe($I.annotate("CreateRow", { description: "The columns of an itemRow row that say which confirm created it" }))
) {}

const HeldCreateFromRow = CreateRow.pipe(
  S.decodeTo(S.toType(HeldCreate), {
    decode: SchemaGetter.transform(({ item, confirm, sourceRow, sourcePart }) =>
      HeldCreate.make({ item, confirm, row: sourceRow, part: sourcePart })
    ),
    encode: SchemaGetter.forbidden(
      () => "An item row is written by the ItemRows projection, never back into a read row"
    )
  }),
  $I.annotate("HeldCreateFromRow", { description: "An itemRow row read as the item an import created" })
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
export const heldItemRows = { created: HeldCreateFromRow, copy: HeldReplace }
