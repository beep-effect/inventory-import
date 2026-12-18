/**
 * Better Auth's `jwks` table for MCP.
 *
 * @packageDocumentation
 */

import { sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `jwks`. The {@link date} columns record creation and optional expiry. {@link oauthChecks}
 * supplies the table constraints.
 *
 * @category models
 */
export const jwks = sqliteTable(
  "jwks",
  {
    id: text("id").primaryKey(),
    publicKey: text("publicKey").notNull(),
    privateKey: text("privateKey").notNull(),
    createdAt: date("createdAt").notNull(),
    expiresAt: date("expiresAt"),
    alg: text("alg"),
    crv: text("crv")
  },
  (table) => oauthChecks({ table: "jwks", columns: table })
)
