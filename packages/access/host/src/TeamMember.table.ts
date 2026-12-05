/**
 * Better Auth's `teamMember` table: one sign-in account in one team. The account must already be a member of the
 * team's organization.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { team } from "./Team.table.ts"
import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `teamMember`: one account in one team.
 *
 * @category models
 */
export const teamMember = sqliteTable(
  "teamMember",
  {
    id: text("id").primaryKey(),
    teamId: text("teamId")
      .notNull()
      .references(() => team.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    membershipKey: text("membershipKey").unique(),
    createdAt: date("createdAt").notNull()
  },
  (t) => [
    ...authChecks({ table: "teamMember", columns: t }),
    index("teamMember_teamId_idx").on(t.teamId),
    index("teamMember_userId_idx").on(t.userId),
    uniqueIndex("teamMember_teamId_userId_uidx").on(t.teamId, t.userId)
  ]
)
