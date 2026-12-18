/**
 * Better Auth's `teamMember` table: one sign-in account ({@link user}) in one {@link team}.
 * The account must already be a member of the team's organization.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, uniqueIndex } from "drizzle-orm/sqlite-core"

import { team } from "./Team.table.ts"
import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"
import { teamMemberFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"

/**
 * `teamMember`: one {@link user} in one {@link team}.
 *
 * @category models
 */
export const teamMember = sqliteTable("teamMember", teamMemberFields({ kinds: d1ColumnKinds, team, user }), (t) => [
  ...authChecks({ table: "teamMember", columns: t }),
  index("teamMember_teamId_idx").on(t.teamId),
  index("teamMember_userId_idx").on(t.userId),
  uniqueIndex("teamMember_teamId_userId_uidx").on(t.teamId, t.userId)
])
