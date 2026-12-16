/**
 * Better Auth's `oauthClientAssertion` table for MCP.
 *
 * @packageDocumentation
 */

import { sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthClientAssertion`.
 *
 * @category models
 */
export const oauthClientAssertion = sqliteTable(
  "oauthClientAssertion",
  {
    id: text("id").primaryKey(),
    expiresAt: date("expiresAt").notNull()
  },
  (table) => oauthChecks({ table: "oauthClientAssertion", columns: table })
)
