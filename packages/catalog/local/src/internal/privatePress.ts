/**
 * A press belongs to the unsent prefix or the Redo suffix of a private draft, never both.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core"

import { orderedBody } from "./privateDraft.ts"

/**
 * The stable id catches an accidental second application even across owner changes.
 *
 * @category constants
 */
export const privatePress = pgTable("privatePress", { id: uuid().notNull().unique(), ...orderedBody() }, (t) => [
  primaryKey({ columns: [t.draft, t.seq] }),
  check("privatePress_seq_natural", sql`${t.seq} >= 0`)
])
