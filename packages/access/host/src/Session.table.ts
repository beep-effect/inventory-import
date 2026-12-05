/**
 * Better Auth's `session` table, as the migrations store it: one signed-in browser, deleted with its user.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `session`: one signed-in browser, and the organization it acts in.
 *
 * @category models
 */
export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: date("expiresAt").notNull(),
    token: text("token").notNull().unique(),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt").notNull(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("activeOrganizationId"),
    activeTeamId: text("activeTeamId"),
    impersonatedBy: text("impersonatedBy"),
    impersonatorName: text("impersonatorName")
  },
  (t) => [...authChecks({ table: "session", columns: t }), index("session_userId_idx").on(t.userId)]
)
