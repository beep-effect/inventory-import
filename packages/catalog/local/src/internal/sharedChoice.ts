/**
 * How far each choice of a shared draft has come. A choice is one row, so that saving one leaves the others and the
 * draft unwritten.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { sharedDraft } from "./sharedDraft.ts"

/**
 * The choice's content is kept with its delivery: a new edit deletes the cancelled presses, and an Undo whose outcome
 * is unknown still needs the choice it was pressed on.
 *
 * @category constants
 */
export const sharedChoice = pgTable(
  "sharedChoice",
  {
    id: uuid().notNull().unique(),
    draft: uuid()
      .notNull()
      .references(() => sharedDraft.draft, { onDelete: "cascade" }),
    seq: integer().notNull(),
    opening: integer().notNull(),
    intent: text().notNull(),
    delivery: text().notNull()
  },
  (t) => [
    primaryKey({ columns: [t.draft, t.seq] }),
    check("sharedChoice_seq_natural", sql`${t.seq} >= 0`),
    check("sharedChoice_opening_natural", sql`${t.opening} >= 0`)
  ]
)
