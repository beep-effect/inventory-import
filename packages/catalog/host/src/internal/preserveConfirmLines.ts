/**
 * Preserves committed confirm lines into `activity` in the same D1 batch before an import's removal erases
 * `importBatch`. A confirm whose D1 write was refused holds no `importBatch` row and is never copied.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, eq, inArray, notExists, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders, DrizzleBuilt } from "@beep/d1/Drizzle"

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

/** Inputs shared by the confirm-line preservation statements before `importBatch` is deleted. */
interface PreserveConfirmInput {
  readonly db: DrizzleBuilders
  readonly organizationId: string
  readonly importId: string
  readonly guard: SQL | undefined
  readonly source: "Model" | "Batch"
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
          eq(existing.pressId, importBatch.id),
          inArray(existing.action, confirmActions)
        )
      )
  )
}

// RFC 4122 UUID v4 built in SQLite for fallback activity rows, avoiding both PK collision with ConfirmFailed
// (which stores the batch id as activity.id) and abs(random()) overflow on INT64_MIN.
const freshActivityUuid = () =>
  sql`lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`.as(
    "id"
  )

/**
 * Preserves every committed confirm line for `importId` into `activity` before `importBatch` is deleted:
 * from projected `importLineRow` (`"Model"`) or synthesized from `importBatch`, `importDraft`, and
 * `importBatchRow` when `importLineRow` has not been projected yet (`"Batch"`).
 *
 * @category constructors
 */
export const preserveConfirmLines = ({
  db,
  organizationId,
  importId,
  guard,
  source
}: PreserveConfirmInput): DrizzleBuilt =>
  source === "Model"
    ? db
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
              fact: importLineRow.fact,
              pressId: importBatch.id
            })
            .from(importLineRow)
            .innerJoin(
              importBatch,
              and(
                eq(importBatch.organizationId, importLineRow.organizationId),
                eq(importBatch.id, importLineRow.pressId)
              )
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
    : db
        .insert(activity)
        .select(
          db
            .select({
              organizationId: importBatch.organizationId,
              id: freshActivityUuid(),
              actorId: importBatch.confirmedById,
              actorName: importBatch.confirmedByName,
              operator: sql`COALESCE(${importBatch.confirmedOperator}, ${importBatchRow.confirmedOperator})`.as(
                "operator"
              ),
              action: sql`'Imported'`.as("action"),
              detail: sql`''`.as("detail"),
              createdAt: importBatch.confirmedAt,
              fact: sql`json_object('_tag', 'Imported', 'created', ${importBatch.created}, 'updated', ${importBatch.updated}, 'fileName', ${importDraft.fileName})`.as(
                "fact"
              ),
              pressId: importBatch.id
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
                noExistingConfirmLine(db)
              )
            )
        )
        .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
