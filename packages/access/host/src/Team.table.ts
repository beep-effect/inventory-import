/**
 * Better Auth's `team` table: a named group of one organization's members. Membership in a team changes nothing
 * about who may see or change items and imports.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { organization } from "./Organization.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `team`: one named group in an organization.
 *
 * @category models
 */
export const team = sqliteTable(
  "team",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    memberCount: integer("memberCount").notNull().default(0),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt")
  },
  (t) => [...authChecks({ table: "team", columns: t }), index("team_organizationId_idx").on(t.organizationId)]
)
