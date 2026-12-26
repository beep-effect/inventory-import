/**
 * Which confirm of an import counts as its last, for the lists that read `importBatchRow`. The one thing not to break: a
 * confirm whose counts are not written yet is still being written, and never stands for its import early.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, desc, eq, isNotNull, sql } from "drizzle-orm"
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { alias } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"

import { importBatchRow } from "../ImportBatchRow.table.ts"

/**
 * The one builder a predicate or a read of the model's tables needs, given by a read and by a write alike.
 *
 * @category models
 */
export type Selects = Pick<DrizzleBuilders, "select">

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
