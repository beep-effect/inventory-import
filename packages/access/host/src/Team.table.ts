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
import { teamColumns } from "./internal/groupColumns.ts"

/**
 * `team`: one named group in an organization.
 *
 * @category models
 */
export const team = sqliteTable(
  "team",
  teamColumns(
    (name) => text(name),
    (name) => integer(name),
    (name) => date(name),
    organization
  ),
  (t) => [...authChecks({ table: "team", columns: t }), index("team_organizationId_idx").on(t.organizationId)]
)
