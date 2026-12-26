/**
 * The changed values each import wrote, read from the rows the catalog's model keeps: `importChangeRow`, the press of
 * each, and the items and copies that say whether a taken-back value is still stored.
 *
 * @packageDocumentation
 */

import { and, eq, isNotNull, ne, notExists, sql } from "drizzle-orm"

import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importChangeRow } from "../ImportChangeRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import { itemRowCopy } from "../ItemRowCopy.table.ts"
import type { Selects } from "./modelAlone.ts"

// A value counts as taken back when its confirm was taken back and the item it went into is gone with it, or, for a
// replace, was put back as it was: a copy not put back is a replace still in force, for as long as its item is stored.
const valueTakenBack = (db: Selects) =>
  and(
    isNotNull(importBatchRow.takeBackId),
    notExists(
      db
        .select({ one: sql`1` })
        .from(itemRow)
        .where(
          and(
            eq(itemRow.organizationId, importChangeRow.organizationId),
            eq(itemRow.importId, importChangeRow.importId),
            eq(itemRow.confirm, importChangeRow.batch),
            eq(itemRow.sourceRow, importChangeRow.rowNumber),
            eq(itemRow.sourcePart, importChangeRow.part)
          )
        )
    ),
    notExists(
      db
        .select({ one: sql`1` })
        .from(itemRowCopy)
        .innerJoin(
          itemRow,
          and(eq(itemRow.organizationId, itemRowCopy.organizationId), eq(itemRow.item, itemRowCopy.item))
        )
        .where(
          and(
            eq(itemRowCopy.organizationId, importChangeRow.organizationId),
            sql`${itemRowCopy.item} = ${importChangeRow.organizationId} || '/' || ${importChangeRow.sku}`,
            eq(itemRowCopy.confirm, importChangeRow.batch),
            eq(itemRowCopy.restored, 0)
          )
        )
    )
  )

/**
 * The values the organization's imports wrote, for every confirm whose counts are written.
 *
 * **Details**
 *
 * A value is dated by its own confirm's moment. `importChangeRow.at` is when the items were written, which is later. An
 * older change holds its basis as plain wording, which reads as a row with no `basisFormat` does.
 *
 * @category constructors
 */
export const changesOfModel = ({ db, org }: { readonly db: Selects; readonly org: string }) =>
  db
    .select({
      importId: importChangeRow.importId,
      fileName: importDraft.fileName,
      rowNumber: sql<number>`${importChangeRow.rowNumber}`.as("rowNumber"),
      sku: importChangeRow.sku,
      field: sql<string>`${importChangeRow.field}`.as("field"),
      from: sql<string>`json_extract(${importChangeRow.change}, '$.from')`.as("from"),
      to: sql<string>`json_extract(${importChangeRow.change}, '$.to')`.as("to"),
      source: sql<string>`CASE ${importChangeRow.how} WHEN 'AppliedByRule' THEN 'Rule' WHEN 'Typed' THEN 'Person'
        ELSE json_extract(${importChangeRow.change}, '$.source') END`.as("source"),
      decidedBy: sql<string>`CASE ${importChangeRow.how} WHEN 'AppliedByRule' THEN 'Rule' ELSE 'Person' END`.as(
        "decidedBy"
      ),
      decidedByName: importChangeRow.decidedByName,
      how: importChangeRow.how,
      basis: sql<string | null>`json_extract(${importChangeRow.change}, '$.basis')`.as("basis"),
      basisFormat: sql<
        string | null
      >`CASE json_type(${importChangeRow.change}, '$.basis') WHEN 'text' THEN NULL ELSE 'Case' END`.as("basisFormat"),
      confidence: sql<string | null>`json_extract(${importChangeRow.change}, '$.confidence')`.as("confidence"),
      createdAt: sql<string>`${importBatchRow.confirmedAt}`.as("createdAt"),
      part: sql<number>`${importChangeRow.part}`.as("part"),
      takenBack: sql<number>`(${valueTakenBack(db)})`.as("takenBack")
    })
    // CROSS JOIN keeps the order: the organization's drafts first, each judged before any value of it is read, then
    // that import's values by `importChangeRow_import`, then the press of each. Left to itself SQLite may begin with
    // `importChangeRow` and read every value of the organization to find none.
    .from(importDraft)
    .crossJoin(importChangeRow)
    .crossJoin(importBatchRow)
    .where(
      and(
        eq(importDraft.organizationId, org),
        eq(importChangeRow.organizationId, importDraft.organizationId),
        eq(importChangeRow.importId, importDraft.id),
        eq(importBatchRow.organizationId, importDraft.organizationId),
        eq(importBatchRow.importId, importDraft.id),
        eq(importBatchRow.id, importChangeRow.batch),
        isNotNull(importBatchRow.notImported),
        ne(importDraft.draftStanding, "Removed")
      )
    )
