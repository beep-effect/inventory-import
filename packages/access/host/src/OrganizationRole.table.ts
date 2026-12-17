/**
 * Better Auth's `organizationRole` table: a role an admin defined for one {@link organization}. `base` is
 * admin, editor or viewer. `permission` is the plugin permissions kept, which can only be fewer than that base.
 * `member.role` stays one of the three; `member.definedRole` names a row here.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { index, sqliteTable, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { organization } from "./Organization.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { organizationRoleFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * An admin-defined role scoped to one {@link organization}, with columns supplied by
 * {@link organizationRoleFields}.
 *
 * @category models
 */
export const organizationRole = sqliteTable(
  "organizationRole",
  organizationRoleFields({
    kinds: d1ColumnKinds,
    createdAt: date("createdAt")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
    organization
  }),
  (t) => [
    ...authChecks({ table: "organizationRole", columns: t }),
    index("organizationRole_organizationId_idx").on(t.organizationId),
    index("organizationRole_role_idx").on(t.role),
    uniqueIndex("organizationRole_organizationId_role_uidx").on(t.organizationId, t.role)
  ]
)
