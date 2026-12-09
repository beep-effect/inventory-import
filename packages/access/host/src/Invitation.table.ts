/**
 * The organization plugin's `invitation` table, as the migrations store it. The app adds people from People and sends
 * no invitation, so the table is kept for the plugin; its indexes are the ones Better Auth's performance guide asks for.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { organization } from "./Organization.table.ts"
import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `invitation`: an email asked to join an organization.
 *
 * @category models
 */
export const invitation = sqliteTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").notNull(),
    expiresAt: date("expiresAt").notNull(),
    createdAt: date("createdAt").notNull(),
    inviterId: text("inviterId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    teamId: text("teamId")
  },
  (t) => [
    ...authChecks({ table: "invitation", columns: t }),
    index("invitation_organizationId_idx").on(t.organizationId),
    index("invitation_email_idx").on(t.email)
  ]
)
