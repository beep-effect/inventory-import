/**
 * The complete stored rows of `item`, `itemRow` and `itemRowCopy`, every column included. They import no table, so
 * each of those tables derives its checks from its row here and the audit counts the same predicates.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { D1Instant } from "@beep/d1/D1Instant"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { copyFields, createdFields } from "./heldItemRows.ts"
import { $I } from "./identity.ts"
import { itemReadFields } from "./itemRow.ts"

/** All stored columns of `itemRow`, including when the item was created and its revision, which `HeldItems` omits. */
class ItemRowStorageRow extends S.Opaque<ItemRowStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...createdFields,
    createdAt: D1Instant.annotateKey({ description: "When the item's create was committed" }),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
      description: "1 as the create made it, one more for each replace, restore and edit"
    }),
    changedById: S.OptionFromNullOr(MemberId).annotateKey({ description: "Member whose replace or edit is the last" }),
    changedBy: S.OptionFromNullOr(S.String).annotateKey({
      description: "That member's name when the change was written"
    }),
    changedAt: S.OptionFromNullOr(D1Instant).annotateKey({ description: "When that replace or edit was committed" })
  }).pipe($I.annotate("ItemRowStorageRow", { description: "The complete stored row of itemRow" }))
) {}

/** All stored columns of `itemRowCopy`, including those omitted from the reader. */
class ItemRowCopyStorageRow extends S.Opaque<ItemRowCopyStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...copyFields,
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
    stream: S.String.annotateKey({ description: "Journal stream that produced the row" }),
    seq: S.Int.annotateKey({ description: "Sequence within the stream" }),
    restored: S.BooleanFromBit.annotateKey({ description: "Whether this stored copy has been restored" }),
    changedById: S.OptionFromNullOr(MemberId).annotateKey({ description: "Member who had changed the item before it" }),
    changedBy: S.OptionFromNullOr(S.String).annotateKey({ description: "Name of that member at the earlier change" }),
    changedAt: S.OptionFromNullOr(D1Instant).annotateKey({ description: "When that earlier change was committed" })
  }).pipe($I.annotate("ItemRowCopyStorageRow", { description: "The complete stored row of itemRowCopy" }))
) {}

/** All stored columns of `item`, including those omitted from the reader. */
class ItemStorageRow extends S.Opaque<ItemStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...itemReadFields,
    organizationId: OrganizationId.annotateKey({ description: "Organization that owns the row" }),
    importId: ImportId.annotateKey({ description: "Import to which the row belongs" }),
    skuKey: S.String.annotateKey({ description: "Normalized stock code used for lookup" }),
    batchId: S.String.annotateKey({ description: "Confirm that produced the item" }),
    sourceRow: S.Int.annotateKey({ description: "Row number in the imported file" }),
    sourcePart: S.Int.annotateKey({ description: "Part of the source row" }),
    createdById: MemberId.annotateKey({ description: "Member who created the item" }),
    updatedById: S.OptionFromNullOr(MemberId).annotateKey({ description: "Member who last updated the item" }),
    updatedBy: S.OptionFromNullOr(S.String).annotateKey({ description: "Name recorded at the last item update" }),
    updatedAt: S.OptionFromNullOr(D1Instant).annotateKey({ description: "When the row was last updated" })
  }).pipe($I.annotate("ItemStorageRow", { description: "The complete stored row of item" }))
) {}

/**
 * The stored row of each table of the items family, by its stored name.
 *
 * @category constants
 */
export const itemFamilyRows = {
  item: ItemStorageRow,
  itemRow: ItemRowStorageRow,
  itemRowCopy: ItemRowCopyStorageRow
}
