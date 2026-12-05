/**
 * Better Auth's `jwks` table for MCP.
 *
 * @packageDocumentation
 */

import { sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

/**
 * Better Auth model `jwks`.
 *
 * @category models
 */
export const jwks = sqliteTable("jwks", {
  id: text("id").primaryKey(),
  publicKey: text("publicKey").notNull(),
  privateKey: text("privateKey").notNull(),
  createdAt: date("createdAt").notNull(),
  expiresAt: date("expiresAt"),
  alg: text("alg"),
  crv: text("crv")
})
