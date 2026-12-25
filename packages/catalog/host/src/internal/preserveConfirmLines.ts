/**
 * Preserves committed confirm and take-back lines into `activity` in the same D1 batch before an import's removal erases
 * `importBatch`. A confirm whose D1 write was refused holds no `importBatch` row and is never copied. An import only the
 * model's tables hold keeps the lines the model wrote for its presses, a refused press's apart: `pressHeldByModelAlone`
 * says which presses.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, eq, inArray, isNotNull, isNull, notExists, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders, DrizzleBuilt } from "@beep/d1/Drizzle"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { activity } from "@inventory/access-host/Activity.table"

import { importBatch } from "../ImportBatch.table.ts"
import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importLineRow } from "../ImportLineRow.table.ts"
import { $I } from "./identity.ts"
import type { Selects } from "./modelAlone.ts"
import { pressHeldByModelAlone } from "./modelAlone.ts"

/**
 * The stored action values on `importLineRow` and `activity` that record a committed confirm.
 *
 * @category constants
 */
export const confirmActions = ["Imported", "ImportedItems"] as const

// The stored action of a take-back line: the fact's tag, or the title on a line with none.
const takeBackActions = ["TookBack", "TookBackAnImport"] as const

// The columns of a press the checks for its original line read, on today's table and on the model's.
type Press = typeof importBatch | typeof importBatchRow

// Older lines without a press id share the member and timestamp stamped on every batch the press reversed.
const noLineOfTakeBack = ({ db, press }: { readonly db: Selects; readonly press: Press }): SQL =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(activity)
      .where(
        and(
          eq(activity.organizationId, press.organizationId),
          inArray(activity.action, [...takeBackActions, "FinishedTakeBack", "FinishedACutOffTakeBack"]),
          or(
            eq(activity.pressId, press.takeBackId),
            and(
              isNull(activity.pressId),
              eq(activity.actorId, press.takenBackById),
              eq(activity.createdAt, press.takenBackAt)
            )
          )
        )
      )
  )

/**
 * A take-back keeps its original counts: true for a row of `importBatch` whose take-back `activity` holds no line of.
 *
 * @category predicates
 */
export const noOriginalTakeBack = (db: Selects): SQL => noLineOfTakeBack({ db, press: importBatch })

/**
 * Which committed lines one statement keeps: the confirm lines the model wrote, the ones it has yet to write, the
 * take-backs, or both kinds for an import only the model's tables hold
 *
 * @see {@link PreservedLines.Encoded} for the input alternatives including `"Model"` and `"ModelAlone"`
 * @category models
 */
export const PreservedLines = LiteralKit(["Model", "Batch", "TakeBack", "ModelAlone"]).pipe(
  $I.annotate("PreservedLines", {
    description:
      "Which committed lines one statement keeps: the confirm lines the model wrote, the ones it has yet to write, the take-backs, or both kinds for an import only the model's tables hold"
  })
)

export type PreservedLines = typeof PreservedLines.Type
export declare namespace PreservedLines {
  /**
   * The name of one pass over the lines a removal keeps.
   *
   * @see {@link PreservedLines} for the schema that distinguishes the passes
   * @category models
   */
  export type Encoded = "Model" | "Batch" | "TakeBack" | "ModelAlone"
}

/** Inputs shared by the confirm-line preservation statements before `importBatch` is deleted. */
interface PreserveConfirmInput {
  readonly db: DrizzleBuilders
  readonly organizationId: string
  readonly importId: string
  readonly guard: SQL | undefined
  readonly source: PreservedLines
}

const noExistingConfirmLine = ({ db, press }: { readonly db: Selects; readonly press: Press }): SQL => {
  const existing = alias(activity, "existingActivity")
  return notExists(
    db
      .select({ one: sql`1` })
      .from(existing)
      .where(
        and(
          eq(existing.organizationId, press.organizationId),
          eq(existing.pressId, press.id),
          inArray(existing.action, confirmActions)
        )
      )
  )
}

// The lines the model wrote for the confirms and the take-backs of an import only its tables hold. A take-back that
// reversed several confirms joins each, and its line is kept once.
const preserveModelAlone = ({
  db,
  organizationId,
  importId,
  guard
}: Omit<PreserveConfirmInput, "source">): DrizzleBuilt =>
  db
    .insert(activity)
    .select(
      db
        .selectDistinct({
          organizationId: importLineRow.organizationId,
          id: importLineRow.id,
          actorId: importLineRow.actorId,
          actorName: importLineRow.actorName,
          operator: importLineRow.operator,
          action: importLineRow.action,
          detail: importLineRow.detail,
          createdAt: importLineRow.createdAt,
          fact: importLineRow.fact,
          pressId: importLineRow.pressId
        })
        .from(importDraft)
        .innerJoin(importBatchRow, pressHeldByModelAlone(db))
        .innerJoin(
          importLineRow,
          and(
            eq(importLineRow.organizationId, importBatchRow.organizationId),
            or(
              and(
                eq(importLineRow.pressId, importBatchRow.id),
                inArray(importLineRow.action, confirmActions),
                noExistingConfirmLine({ db, press: importBatchRow })
              ),
              and(
                eq(importLineRow.pressId, importBatchRow.takeBackId),
                inArray(importLineRow.action, takeBackActions),
                noLineOfTakeBack({ db, press: importBatchRow })
              )
            )
          )
        )
        .where(and(eq(importDraft.organizationId, organizationId), eq(importDraft.id, importId), guard))
    )
    .onConflictDoNothing({ target: [activity.organizationId, activity.id] })

// RFC 4122 UUID v4 built in SQLite for fallback activity rows, avoiding both PK collision with ConfirmFailed
// (which stores the batch id as activity.id) and abs(random()) overflow on INT64_MIN.
const freshActivityUuid = () =>
  sql`lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`.as(
    "id"
  )

/**
 * Preserves every committed confirm line for `importId` into `activity` before `importBatch` is deleted:
 * from projected `importLineRow` (`"Model"`) or synthesized from `importBatch`, `importDraft`, and
 * `importBatchRow` when `importLineRow` has not been projected yet (`"Batch"`). The `"TakeBack"` pass
 * keeps one line per reversal, summing its batches only if the projected line is still pending. For an import with no
 * `importBatch` left, the `"ModelAlone"` pass keeps both kinds from `importLineRow`.
 *
 * @category constructors
 */
export const preserveConfirmLines = ({
  db,
  organizationId,
  importId,
  guard,
  source
}: PreserveConfirmInput): DrizzleBuilt => {
  if (source === "ModelAlone") return preserveModelAlone({ db, organizationId, importId, guard })
  if (source === "TakeBack")
    return db
      .insert(activity)
      .select(
        db
          .select({
            organizationId: importBatch.organizationId,
            id: sql`coalesce(${importLineRow.id}, ${freshActivityUuid().sql})`.as("id"),
            actorId: sql`${importBatch.takenBackById}`.as("actorId"),
            actorName: sql`coalesce(${importLineRow.actorName}, ${importBatch.takenBackByName})`.as("actorName"),
            operator: sql`coalesce(${importLineRow.operator}, ${importBatchRow.takenBackOperator})`.as("operator"),
            action: sql`coalesce(${importLineRow.action}, 'TookBack')`.as("action"),
            detail: sql`coalesce(${importLineRow.detail}, '')`.as("detail"),
            createdAt: sql`coalesce(${importLineRow.createdAt}, ${importBatch.takenBackAt})`.as("createdAt"),
            fact: sql`CASE WHEN ${importLineRow.id} IS NOT NULL THEN ${importLineRow.fact}
          ELSE json_object('_tag','TookBack','fileName',${importDraft.fileName},'removed',sum(${importBatch.removed}),
            'restored',sum(${importBatch.restored}),'kept',sum(${importBatch.kept})) END`.as("fact"),
            pressId: importBatch.takeBackId
          })
          .from(importBatch)
          .innerJoin(
            importDraft,
            and(eq(importDraft.organizationId, importBatch.organizationId), eq(importDraft.id, importBatch.importId))
          )
          .leftJoin(
            importLineRow,
            and(
              eq(importLineRow.organizationId, importBatch.organizationId),
              eq(importLineRow.pressId, importBatch.takeBackId),
              inArray(importLineRow.action, takeBackActions)
            )
          )
          .leftJoin(
            importBatchRow,
            and(eq(importBatchRow.organizationId, importBatch.organizationId), eq(importBatchRow.id, importBatch.id))
          )
          .where(
            and(
              eq(importBatch.organizationId, organizationId),
              eq(importBatch.importId, importId),
              isNotNull(importBatch.takeBackId),
              guard,
              noOriginalTakeBack(db)
            )
          )
          .groupBy(importBatch.organizationId, importBatch.takeBackId)
      )
      .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
  return source === "Model"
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
                noExistingConfirmLine({ db, press: importBatch })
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
                noExistingConfirmLine({ db, press: importBatch })
              )
            )
        )
        .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
}
