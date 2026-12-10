/**
 * The read of an import's outcome rows, one for each part of each file row, in the file's order.
 *
 * @packageDocumentation
 */

import { and, eq } from "drizzle-orm"

import type { DrizzleReads } from "@beep/d1/Drizzle"

import { importOutcomeRow } from "../ImportOutcomeRow.table.ts"

/**
 * The select of one import's outcome rows as `StoredOutcome` reads them, ordered by row and part.
 *
 * @category constructors
 */
export const outcomeRowsOf =
  ({ organizationId, importId }: { readonly organizationId: string; readonly importId: string }) =>
  (db: DrizzleReads) =>
    db
      .select({
        importId: importOutcomeRow.importId,
        rowNumber: importOutcomeRow.rowNumber,
        part: importOutcomeRow.part,
        sku: importOutcomeRow.sku,
        name: importOutcomeRow.name,
        outcome: importOutcomeRow.outcome,
        reason: importOutcomeRow.reason,
        reasonFormat: importOutcomeRow.reasonFormat,
        decidedBy: importOutcomeRow.decidedBy
      })
      .from(importOutcomeRow)
      .where(and(eq(importOutcomeRow.organizationId, organizationId), eq(importOutcomeRow.importId, importId)))
      .orderBy(importOutcomeRow.rowNumber, importOutcomeRow.part)
