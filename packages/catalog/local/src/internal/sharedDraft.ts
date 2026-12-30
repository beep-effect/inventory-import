/**
 * How a private draft is shared, beside the draft it belongs to. A draft without a row here has never been shared.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { boolean, check, integer, pgTable, text, uuid } from "drizzle-orm/pg-core"

import { privateDraft } from "./privateDraft.ts"

/**
 * The upload's key and its id are part of the state, saved before the request that carries them. `run` is the delivery
 * that may write here: an answer that reaches an earlier one is dropped.
 *
 * @category constants
 */
export const sharedDraft = pgTable(
  "sharedDraft",
  {
    draft: uuid()
      .primaryKey()
      .references(() => privateDraft.id, { onDelete: "cascade" }),
    state: text().notNull(),
    paused: boolean().notNull().default(false),
    opening: integer().notNull().default(0),
    run: uuid()
  },
  (t) => [check("sharedDraft_opening_natural", sql`${t.opening} >= 0`)]
)
