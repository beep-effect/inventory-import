/**
 * The reads of the tables a confirm and a take-back wrote before the catalog's model answered them: `importBatch`,
 * `importOutcome` and `importChange`. No screen reads them. The one thing not to break: a member that a person's
 * request reaches never asks one of these.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, exists, sql } from "drizzle-orm"

import { activity } from "@inventory/access-host/Activity.table"

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import type { ImportStoreKit, Scope } from "./importKit.ts"
import { OutcomeRead } from "./importRows.ts"
import { decodeStoredRows } from "./storage.ts"

/**
 * The reads of what the former confirm and take-back stored, for the store's own members alone.
 *
 * @category constructors
 */
export const formerOf = (kit: ImportStoreKit) => {
  const { query, Scope, BatchRow } = kit

  const selectOutcomes = SqlSchema.findAll({
    Request: Scope,
    Result: S.Unknown,
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            rowNumber: importOutcome.rowNumber,
            part: importOutcome.part,
            sku: importOutcome.sku,
            name: importOutcome.name,
            outcome: importOutcome.outcome,
            reason: importOutcome.reason,
            reasonFormat: importOutcome.reasonFormat,
            decidedBy: importOutcome.decidedBy,
            decidedByName: importOutcome.decidedByName
          })
          .from(importOutcome)
          .where(and(eq(importOutcome.organizationId, org), eq(importOutcome.importId, id)))
          .orderBy(importOutcome.rowNumber, importOutcome.part)
      )
  })
  const decodeOutcomes = decodeStoredRows({ row: OutcomeRead, step: "Imports.outcomes" })
  const findOutcomes = (scope: Scope) => decodeOutcomes(selectOutcomes(scope))
  const findBatches = SqlSchema.findAll({
    Request: Scope,
    Result: BatchRow,
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            id: importBatch.id,
            confirmedByName: importBatch.confirmedByName,
            confirmedAt: importBatch.confirmedAt,
            created: importBatch.created,
            updated: importBatch.updated,
            already: importBatch.already,
            notImported: importBatch.notImported,
            takenBackByName: importBatch.takenBackByName,
            takenBackAt: importBatch.takenBackAt,
            takeBackId: importBatch.takeBackId,
            removed: importBatch.removed,
            restored: importBatch.restored,
            kept: importBatch.kept,
            takenBackLate: importBatch.takenBackLate,
            confirmedLate: exists(
              db
                .select({ one: sql`1` })
                .from(activity)
                .where(
                  and(
                    eq(activity.organizationId, importBatch.organizationId),
                    eq(activity.pressId, importBatch.id),
                    eq(activity.action, "FinishedImport")
                  )
                )
            )
              .mapWith(Number)
              .as("confirmedLate")
          })
          .from(importBatch)
          .where(and(eq(importBatch.organizationId, org), eq(importBatch.importId, id)))
          // The order they were written in breaks a tie: no declared column holds it.
          .orderBy(importBatch.confirmedAt, sql`rowid`)
      )
  })
  // Only the changes of the confirm in force, the newest (the outcome rows are its): a confirm taken back and made
  // again wrote its own, and the result never adds the two up.
  const findFixed = SqlSchema.findOne({
    Request: Scope,
    Result: S.Struct({ rows: S.Int, cells: S.Int }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            rows: sql`COUNT(DISTINCT ${importChange.rowNumber} || '.' || ${importChange.part})`,
            cells: sql`COUNT(*)`
          })
          .from(importChange)
          .innerJoin(
            importOutcome,
            and(
              eq(importOutcome.organizationId, importChange.organizationId),
              eq(importOutcome.importId, importChange.importId),
              eq(importOutcome.rowNumber, importChange.rowNumber),
              eq(importOutcome.part, importChange.part)
            )
          )
          .where(
            and(
              eq(importChange.organizationId, org),
              eq(importChange.importId, id),
              sql`${importChange.how} IN ('AppliedByRule', 'appliedByRule')`,
              sql`${importOutcome.outcome} IN ('Created', 'Updated')`,
              eq(
                importChange.batchId,
                sql`${db
                  .select({ id: importBatch.id })
                  .from(importBatch)
                  .where(and(eq(importBatch.organizationId, org), eq(importBatch.importId, id)))
                  .orderBy(desc(importBatch.confirmedAt), desc(importBatch.id))
                  .limit(1)}`
              )
            )
          )
      )
  })

  return { findOutcomes, findBatches, findFixed }
}

/**
 * What `formerOf` gives.
 *
 * @category models
 */
export type FormerReads = ReturnType<typeof formerOf>
