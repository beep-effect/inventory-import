/**
 * Better Auth's `oauthClientAssertion` table for MCP.
 *
 * @packageDocumentation
 */

import { sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

/**
 * Better Auth model `oauthClientAssertion`.
 *
 * @category models
 */
export const oauthClientAssertion = sqliteTable("oauthClientAssertion", {
  id: text("id").primaryKey(),
  expiresAt: date("expiresAt").notNull()
})
