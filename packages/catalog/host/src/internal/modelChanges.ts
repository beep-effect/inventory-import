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
// put back is a replace still in force, for as long as its item is stored.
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
 * A value is dated when its confirm was committed, as `importChange` dates it: the draft's stamp for the last confirm,
 * the press's own moment for an earlier one. `importChangeRow.at` is when the items were written, which is later. An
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
      from: sql<string>`json_extract(${importChangeRow.change}, '$.from')`,
      to: sql<string>`json_extract(${importChangeRow.change}, '$.to')`,
      source: sql<string>`CASE ${importChangeRow.how} WHEN 'AppliedByRule' THEN 'Rule' WHEN 'Typed' THEN 'Person'
        ELSE json_extract(${importChangeRow.change}, '$.source') END`,
      decidedBy: sql<string>`CASE ${importChangeRow.how} WHEN 'AppliedByRule' THEN 'Rule' ELSE 'Person' END`,
      decidedByName: importChangeRow.decidedByName,
      how: importChangeRow.how,
      basis: sql<string | null>`json_extract(${importChangeRow.change}, '$.basis')`,
      basisFormat: sql<
        string | null
      >`CASE json_type(${importChangeRow.change}, '$.basis') WHEN 'text' THEN NULL ELSE 'Case' END`,
      confidence: sql<string | null>`json_extract(${importChangeRow.change}, '$.confidence')`,
      createdAt: sql<string>`CASE WHEN ${lastPressOfModel(db)} THEN ${importDraft.importedAt}
        ELSE ${importBatchRow.confirmedAt} END`.as("createdAt"),
      part: sql<number>`${importChangeRow.part}`.as("part"),
      takenBack: sql<number>`(${valueTakenBack(db)})`.as("takenBack")
    })
    .from(importChangeRow)
    .innerJoin(
      importDraft,
      and(eq(importDraft.organizationId, importChangeRow.organizationId), eq(importDraft.id, importChangeRow.importId))
    )
    .innerJoin(
      importBatchRow,
      and(
        eq(importBatchRow.organizationId, importChangeRow.organizationId),
        eq(importBatchRow.id, importChangeRow.batch),
        pressHeldByModelAlone(db)
      )
    )
    .where(eq(importChangeRow.organizationId, org))
