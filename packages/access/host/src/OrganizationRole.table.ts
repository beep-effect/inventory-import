/**
 * Better Auth's `organizationRole` table: a role an admin defined for one organization. `base` is admin, editor or
 * viewer. `permission` is the plugin permissions kept, which can only be fewer than that base. `member.role` stays
 * one of the three; `member.definedRole` names a row here.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { organization } from "./Organization.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `organizationRole`: one admin-defined role.
 *
 * @category models
 */
export const organizationRole = sqliteTable(
  "organizationRole",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    permission: text("permission").notNull(),
    base: text("base").notNull(),
    createdAt: date("createdAt")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    updatedAt: date("updatedAt")
  },
  (t) => [
    ...authChecks({ table: "organizationRole", columns: t }),
    index("organizationRole_organizationId_idx").on(t.organizationId),
    index("organizationRole_role_idx").on(t.role),
    uniqueIndex("organizationRole_organizationId_role_uidx").on(t.organizationId, t.role)
  ]
)
