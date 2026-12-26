/**
 * Which imports only the model's tables hold, and which of their confirms count. The past list, the changed values and
 * the lines kept at a removal read `importBatch` and the tables beside it while those hold any confirm of the import,
 * and the model's tables once they hold none. The one thing not to break: the choice is made for the whole import,
 * never for one press, so a confirm the model took and today's tables have not yet written shows nothing early.
 *
 * **Details**
 *
 * `importDraft.importedAt` is stamped by the batch that commits a confirm and stays through a take-back and a reopen.
 * An import without it was never confirmed, whatever the model holds of a press on it.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, desc, eq, inArray, isNotNull, notExists, sql } from "drizzle-orm"
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"

import { importBatch } from "../ImportBatch.table.ts"
import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importDraft } from "../ImportDraft.table.ts"

/**
 * The one builder a predicate or a read of the model's tables needs, given by a read and by a write alike.
 *
 * @category models
 */
export type Selects = Pick<DrizzleBuilders, "select">

const heldBatch = alias(importBatch, "heldBatch")
const laterPress = alias(importBatchRow, "laterPress")

/** A table whose rows are confirms: today's or the model's, under its own name or another. */
type Confirms = SQLiteTable & { readonly confirmedAt: SQLiteColumn }

/**
 * The one order that decides which confirm of an import is its last: the one confirmed last, and of two at the same
 * moment the one recorded later. Every read of an import's last confirm orders by it and takes the first row.
 *
 * **Gotchas**
 *
 * It ranks every confirm it is given. A read that must leave out one still being written, or one told to the person as
 * failed, says so in its own condition.
 *
 * @category getters
 */
export const lastConfirmFirst = (confirms: Confirms): readonly [SQL, SQL] => [
  desc(confirms.confirmedAt),
  sql`${confirms}.rowid DESC`
]

// A press whose failure line is in the trail was told to the person as failed: the line's id is the press's own.
const notRefused = ({
  db,
  press
}: {
  readonly db: Selects
  readonly press: typeof importBatchRow | typeof laterPress
}): SQL =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(activity)
      .where(
        and(
          eq(activity.organizationId, press.organizationId),
          eq(activity.id, press.id),
          inArray(activity.action, ["ConfirmFailed", failedAction.Confirm])
        )
      )
  )

/**
 * True for a row of `importDraft` whose confirms only the model's tables hold.
 *
 * @category predicates
 */
export const draftHeldByModelAlone = (db: Selects): SQL | undefined =>
  and(
    isNotNull(importDraft.importedAt),
    notExists(
      db
        .select({ one: sql`1` })
        .from(heldBatch)
        .where(and(eq(heldBatch.organizationId, importDraft.organizationId), eq(heldBatch.importId, importDraft.id)))
    )
  )

/**
 * True for a row of `importBatchRow` that is a confirm of the draft beside it, its counts written and never told to the
 * person as failed, where only the model's tables hold the import.
 *
 * @category predicates
 */
export const pressHeldByModelAlone = (db: Selects): SQL | undefined =>
  and(
    eq(importBatchRow.organizationId, importDraft.organizationId),
    eq(importBatchRow.importId, importDraft.id),
    isNotNull(importBatchRow.notImported),
    notRefused({ db, press: importBatchRow }),
    draftHeldByModelAlone(db)
  )

/**
 * True for the row of `importBatchRow` that is its import's last confirm with its counts written and never told to the
 * person as failed. While a later confirm is still being written the earlier one stays the last, with its own name,
 * moment and counts. Which of two is later is decided by `lastConfirmFirst`.
 *
 * @category predicates
 */
export const lastPressOfModel = (db: Selects): SQL =>
  sql`${importBatchRow}.rowid = ${db
    .select({ at: sql`${laterPress}.rowid` })
    .from(laterPress)
    .where(
      and(
        eq(laterPress.organizationId, importBatchRow.organizationId),
        eq(laterPress.importId, importBatchRow.importId),
        isNotNull(laterPress.notImported),
        notRefused({ db, press: laterPress })
      )
    )
    .orderBy(...lastConfirmFirst(laterPress))
    .limit(1)}`
