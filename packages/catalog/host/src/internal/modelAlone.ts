/**
 * Which confirm of an import counts as its last, for the lists that read `importBatchRow`. The one thing not to break: a
 * confirm whose counts are not written yet is still being written, and never stands for its import early.
 *
 * **Details**
 *
 * `draftHeldByModelAlone` and `pressHeldByModelAlone` serve only the lines kept at a removal by `ImportStore`'s own
 * `removePastTheModel`, which the app no longer calls. They ask the old tables, where `importDraft.importedAt` is
 * stamped by the batch that commits a confirm.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, desc, eq, isNotNull, notExists, sql } from "drizzle-orm"
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"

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
 * It ranks every confirm it is given. A read that must leave out one still being written says so in its own condition.
 *
 * @category getters
 */
export const lastConfirmFirst = (confirms: Confirms): readonly [SQL, SQL] => [
  desc(confirms.confirmedAt),
  sql`${confirms}.rowid DESC`
]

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
 * True for a row of `importBatchRow` that is a confirm of the draft beside it, its counts written, where only the model's tables hold the import.
 *
 * @category predicates
 */
export const pressHeldByModelAlone = (db: Selects): SQL | undefined =>
  and(
    eq(importBatchRow.organizationId, importDraft.organizationId),
    eq(importBatchRow.importId, importDraft.id),
    isNotNull(importBatchRow.notImported),
    draftHeldByModelAlone(db)
  )

/**
 * True for the row of `importBatchRow` that is its import's last confirm with its counts written. While a later confirm is still being written the earlier one stays the last, with its own name,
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
        isNotNull(laterPress.notImported)
      )
    )
    .orderBy(...lastConfirmFirst(laterPress))
    .limit(1)}`
