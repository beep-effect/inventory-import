/**
 * The items as the inventory feed last sent them, before anyone checked them.
 *
 * @packageDocumentation
 */

import { pgTable, text, uuid } from "drizzle-orm/pg-core"

/**
 * One item a row, under the feed's own key. A refetch empties this table and nothing a person made.
 *
 * @category constants
 */
export const comparisonReplica = pgTable("comparisonReplica", {
  item: text().primaryKey(),
  sku: text().notNull().unique("comparisonReplica_sku_unique"),
  generation: uuid().notNull(),
  body: text().notNull()
})
