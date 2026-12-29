/**
 * What the verified items were found equal to, and when.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { boolean, check, pgTable, text } from "drizzle-orm/pg-core"

/**
 * At most one row. No row means no copy was ever found complete. `current` turns false as soon as the feed or the
 * inventory moves on, and the time stays.
 *
 * @category constants
 */
export const comparisonCoverage = pgTable(
  "comparisonCoverage",
  {
    single: boolean().primaryKey().default(true),
    marker: text().notNull(),
    verifiedAt: text().notNull(),
    current: boolean().notNull()
  },
  (t) => [check("comparisonCoverage_single", sql`${t.single}`)]
)
