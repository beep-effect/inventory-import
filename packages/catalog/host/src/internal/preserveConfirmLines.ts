/**
 * Preserves committed confirm lines into `activity` in the same D1 batch before an import's removal erases
 * `importBatch`. A confirm whose D1 write was refused holds no `importBatch` row and is never copied.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, eq, inArray, notExists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"

import { importBatch } from "../ImportBatch.table.ts"
import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importLineRow } from "../ImportLineRow.table.ts"

/**
 * The stored action values on `importLineRow` and `activity` that record a committed confirm.
 *
 * @category constants
 */
export const confirmActions = ["Imported", "ImportedItems"] as const

/** Inputs shared by the two confirm-line preservation statements before `importBatch` is deleted. */
interface PreserveConfirmInput {
  readonly db: DrizzleBuilders
  readonly organizationId: string
  readonly importId: string
  readonly guard: SQL | undefined
}

const noExistingConfirmLine = (db: DrizzleBuilders) => {
  const existing = alias(activity, "existingActivity")
  return notExists(
    db
      .select({ one: sql`1` })
      .from(existing)
      .where(
        and(
          eq(existing.organizationId, importBatch.organizationId),
          eq(existing.createdAt, importBatch.confirmedAt),
          eq(existing.actorId, importBatch.confirmedById),
          inArray(existing.action, confirmActions)
        )
      )
  )
}

/**
 * Copies every committed confirm row in `importLineRow` for `importId` into `activity` before `importBatch` is removed.
 *
 * @category constructors
 */
export const preserveModelConfirmLines = ({ db, organizationId, importId, guard }: PreserveConfirmInput) =>
  db
    .insert(activity)
    .select(
      db
        .select({
          organizationId: importLineRow.organizationId,
          id: importLineRow.id,
          actorId: importLineRow.actorId,
          actorName: importLineRow.actorName,
          operator: importLineRow.operator,
          action: importLineRow.action,
          detail: importLineRow.detail,
          createdAt: importLineRow.createdAt,
          fact: importLineRow.fact
        })
        .from(importLineRow)
        .innerJoin(
          importBatch,
          and(eq(importBatch.organizationId, importLineRow.organizationId), eq(importBatch.id, importLineRow.pressId))
        )
        .where(
          and(
            eq(importLineRow.organizationId, organizationId),
            eq(importBatch.importId, importId),
            inArray(importLineRow.action, confirmActions),
            guard,
            noExistingConfirmLine(db)
          )
        )
    )
    .onConflictDoNothing({ target: [activity.organizationId, activity.id] })

/**
 * Falls back to synthesizing an `Imported` line in `activity` from `importBatch`, `importDraft`, and `importBatchRow`
 * when an import is removed before `ImportBatches` writes `importLineRow`.
 *
 * @category constructors
 */
export const preserveBatchConfirmLines = ({ db, organizationId, importId, guard }: PreserveConfirmInput) => {
  const copied = alias(activity, "copiedActivity")
  return db
    .insert(activity)
    .select(
      db
        .select({
          organizationId: importBatch.organizationId,
          id: importBatch.id,
          actorId: importBatch.confirmedById,
          actorName: importBatch.confirmedByName,
          operator: importBatchRow.confirmedOperator,
          action: sql`'Imported'`.as("action"),
          detail: sql`''`.as("detail"),
          createdAt: importBatch.confirmedAt,
          fact: sql`json_object('_tag', 'Imported', 'created', ${importBatch.created}, 'updated', ${importBatch.updated}, 'fileName', ${importDraft.fileName})`.as(
            "fact"
          )
        })
        .from(importBatch)
        .innerJoin(
          importDraft,
          and(eq(importDraft.organizationId, importBatch.organizationId), eq(importDraft.id, importBatch.importId))
        )
        .leftJoin(
          importBatchRow,
          and(eq(importBatchRow.organizationId, importBatch.organizationId), eq(importBatchRow.id, importBatch.id))
        )
        .where(
          and(
            eq(importBatch.organizationId, organizationId),
            eq(importBatch.importId, importId),
            guard,
            noExistingConfirmLine(db),
            notExists(
              db
                .select({ one: sql`1` })
                .from(copied)
                .innerJoin(
                  importLineRow,
                  and(eq(importLineRow.organizationId, copied.organizationId), eq(importLineRow.id, copied.id))
                )
                .where(
                  and(
                    eq(importLineRow.organizationId, importBatch.organizationId),
                    eq(importLineRow.pressId, importBatch.id),
                    inArray(importLineRow.action, confirmActions)
                  )
                )
            )
          )
        )
    )
    .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
}
