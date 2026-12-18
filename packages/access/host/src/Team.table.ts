/**
 * Better Auth's {@link team} table stores named groups of members within one {@link organization}.
 * Membership in a team changes nothing about who may see or change items and imports.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { organization } from "./Organization.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { teamFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * One named team belonging to the referenced {@link organization}.
 *
 * @category models
 */
export const team = sqliteTable("team", teamFields({ kinds: d1ColumnKinds, organization }), (t) => [
  ...authChecks({ table: "team", columns: t }),
  index("team_organizationId_idx").on(t.organizationId)
])
