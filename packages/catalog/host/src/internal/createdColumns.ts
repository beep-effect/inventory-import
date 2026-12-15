/**
 * The `itemRow` columns an item's row is read from, kept apart from `heldItemRows.ts` so the row codecs, which the
 * table's checks reach, do not import the table.
 *
 * @packageDocumentation
 */

import { itemRow } from "../ItemRow.table.ts"

/**
 * The `itemRow` columns an item's row is read from, under the names `heldItemRows.created` (`heldItemRows.ts`) decodes.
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
  aisle: itemRow.aisle,
  shelfCode: itemRow.shelfCode
}
