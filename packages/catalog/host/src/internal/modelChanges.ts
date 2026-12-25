/**
 * The changed values of the imports only the model's tables hold, as the second half of the read of `importChange`. The
 * one thing not to break: its columns are that read's, under the same keys in the same order, since the two are one
 * `UNION ALL`.
 *
 * @packageDocumentation
 */

import { and, eq, isNotNull, notExists, sql } from "drizzle-orm"

import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importChangeRow } from "../ImportChangeRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { item } from "../Item.table.ts"
import { itemRowCopy } from "../ItemRowCopy.table.ts"
import type { Selects } from "./modelAlone.ts"
import { lastPressOfModel, pressHeldByModelAlone } from "./modelAlone.ts"

// The confirm was taken back, and the item the value went into is gone with it or was put back as it was: a copy not
// put back is a replace still in force, for as long as its item is stored. A row of `importReplaced` goes with its item
// by its foreign key; a copy of the model's stays, so the item is asked for here.
const valueTakenBack = (db: Selects) =>
  and(
    isNotNull(importBatchRow.takeBackId),
    notExists(
      db
        .select({ one: sql`1` })
        .from(item)
        .where(
          and(
            eq(item.organizationId, importChangeRow.organizationId),
            eq(item.batchId, importChangeRow.batch),
            eq(item.sourceRow, importChangeRow.rowNumber),
            eq(item.sourcePart, importChangeRow.part)
          )
        )
    ),
    notExists(
      db
        .select({ one: sql`1` })
        .from(itemRowCopy)
        .innerJoin(item, and(eq(item.organizationId, itemRowCopy.organizationId), eq(item.skuKey, importChangeRow.sku)))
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
 * The values the organization's imports wrote, for every import whose confirms only the model's tables hold.
 *
 * **Details**
 *
 * A value of the last confirm is dated by the draft's stamp, as `importChange` dates it. An earlier confirm's is dated
 * by the moment the model holds for that confirm, the nearest one kept. `importChangeRow.at` is when the items were
 * written, which is later. An older change holds its basis as plain wording, which reads as a row with no
 * `basisFormat` does.
 *
 * **Gotchas**
 *
 * Every expression is named with `.as` under its own key: Drizzle refuses to build a `UNION ALL` whose second half
 * holds an unnamed one.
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
      createdAt: sql<string>`CASE WHEN ${lastPressOfModel(db)} THEN ${importDraft.importedAt}
        ELSE ${importBatchRow.confirmedAt} END`.as("createdAt"),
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
        eq(importBatchRow.id, importChangeRow.batch),
        pressHeldByModelAlone(db)
      )
    )
