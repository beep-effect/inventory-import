/**
 * The saved source description and the number of decisions still in force.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { boolean, check, integer, pgTable, text, uuid } from "drizzle-orm/pg-core"

/**
 * A new revision fences every screen that displayed an earlier one. `reader` is 1 for a CSV and 2 for a workbook.
 *
 * @category constants
 */
export const privateDraft = pgTable(
  "privateDraft",
  {
    id: uuid().primaryKey(),
    head: text().notNull(),
    reviewing: boolean().notNull(),
    reader: integer().notNull().default(1),
    revision: integer().notNull().default(0),
    cursor: integer().notNull().default(0)
  },
  (t) => [
    check("privateDraft_reader_known", sql`${t.reader} in (1, 2)`),
    check("privateDraft_revision_natural", sql`${t.revision} >= 0`),
    check("privateDraft_cursor_valid", sql`${t.cursor} between 0 and ${t.revision}`)
  ]
)

/**
 * Fresh builders for each ordered collection owned by the draft.
 *
 * @category constructors
 */
export const orderedBody = () => ({
  draft: uuid()
    .notNull()
    .references(() => privateDraft.id, { onDelete: "cascade" }),
  seq: integer().notNull(),
  body: text().notNull()
})
