/**
 * Where reading the inventory feed goes on after a stop.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { boolean, check, pgTable, text } from "drizzle-orm/pg-core"

/**
 * At most one row, written in the transaction that writes the items it covers. No row means the feed is read from
 * its start.
 *
 * @category constants
 */
export const comparisonCheckpoint = pgTable(
  "comparisonCheckpoint",
  {
    single: boolean().primaryKey().default(true),
    handle: text().notNull(),
    reached: text().notNull(),
    organizationId: text(),
    marker: text()
  },
  (t) => [check("comparisonCheckpoint_single", sql`${t.single}`)]
)
