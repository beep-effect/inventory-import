/**
 * The items as they stood when the copy was last found complete.
 *
 * @packageDocumentation
 */

import { pgTable, text } from "drizzle-orm/pg-core"

/**
 * Comparisons are read from here only. The table changes in one transaction with its coverage.
 *
 * @category constants
 */
export const comparisonRow = pgTable("comparisonRow", { sku: text().primaryKey(), body: text().notNull() })
