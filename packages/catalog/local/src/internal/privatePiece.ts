/**
 * Each immutable piece has one position in its file.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, pgTable, primaryKey } from "drizzle-orm/pg-core"

import { orderedBody } from "./privateDraft.ts"

/**
 * Pieces stay in reader order even after a rematch.
 *
 * @category constants
 */
export const privatePiece = pgTable("privatePiece", orderedBody(), (t) => [
  primaryKey({ columns: [t.draft, t.seq] }),
  check("privatePiece_seq_natural", sql`${t.seq} >= 0`)
])
