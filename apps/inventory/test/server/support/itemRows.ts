/**
 * An item put in `itemRow` by SQL, for the tests of a reader that need a stored item and no import that made it. The
 * one thing not to break: its values are written through the item's own Schema, so a reader is never handed a record
 * the catalog's model could not have written.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"

const encodeFields = S.encodeEffect(S.fromJsonString(S.toEncoded(ItemFields)))

/** One stored item: whose it is, the import, the confirm and the member that created it, and the values a test reads. */
export type StoredRow = {
  readonly organizationId: string
  readonly importId: string
  readonly member: string
  readonly sku: string
  readonly name: string
  readonly category: ItemFields.Encoded["category"]
  readonly unitCost: string
  readonly version: string
  /** The part of row 2 the item came from: 0 for a row of one item. */
  readonly sourcePart: number
  readonly at: string
}

/** Stores one item, everything the test does not name left empty, as created by row 2 of the import's file. */
export const itemRowStored = Effect.fn("test.itemRowStored")(function* (
  of: StoredRow
): Effect.fn.Return<void, S.SchemaError | SqlError.SqlError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const fields = yield* encodeFields({
    sku: of.sku,
    name: of.name,
    description: null,
    category: of.category,
    uom: "EA",
    unitCost: of.unitCost,
    quantityOnHand: 0,
    reorderPoint: null,
    stocking: { kind: "Active" },
    lotTracked: false,
    tags: [],
    firstReceivedOn: null,
    dimensions: null,
    vendors: []
  })
  yield* sql`INSERT INTO itemRow (organizationId,item,createdBy,importId,confirm,sourceRow,sourcePart,fields,version,createdAt)
  VALUES (${of.organizationId},${`${of.organizationId}/${of.sku}`},${of.member},${of.importId},${`confirm-${of.importId}`},2,${of.sourcePart},${fields},${of.version},${of.at})`
})
