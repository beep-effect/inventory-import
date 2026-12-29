/**
 * The build of an organization's copy that takes its changes, in PostgreSQL.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { bigint, check, pgTable, text, uuid } from "drizzle-orm/pg-core"

/**
 * One row for each organization the copy holds. Every write to the copy locks this row first, so two relays take
 * turns on one organization and neither waits for the other elsewhere.
 *
 * @category constants
 */
export const comparisonBuild = pgTable(
  "comparisonBuild",
  {
    organizationId: text().primaryKey(),
    source: text().notNull(),
    position: bigint({ mode: "number" }).notNull(),
    generation: uuid().notNull(),
    standing: text().notNull()
  },
  (t) => [
    check("comparisonBuild_position_natural", sql`${t.position} >= 0`),
    check("comparisonBuild_standing_known", sql`${t.standing} in ('Filling', 'Replaying', 'Published')`)
  ]
)
