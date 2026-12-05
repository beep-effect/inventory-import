/**
 * Better Auth's `verification` table, as the migrations store it: a value to prove, kept until it expires.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"

/**
 * `verification`: one value waiting to be proved.
 *
 * @category models
 */
export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: date("expiresAt").notNull(),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt").notNull()
  },
  (t) => [...authChecks({ table: "verification", columns: t }), index("verification_identifier_idx").on(t.identifier)]
)
