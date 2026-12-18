/**
 * A person in one organization, {@link member}, as the migrations store it: shared with Better Auth's organization
 * plugin. `userId` is empty for a seeded person nobody has signed in as yet and for a removed member, whose row
 * stays because the audit trail, the imports and their decisions point at it. `UNIQUE (organizationId, id)` is what
 * a tenant table's foreign key to a member points at, so SQL itself refuses a row naming another organization's
 * member.
 *
 * **Details**
 *
 * The database stores the `role` check without a name. {@link authChecks} supplies its name in the table declaration.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text, unique, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { organization } from "./Organization.table.ts"
import { user } from "./User.table.ts"
import { authChecks } from "./internal/authChecks.ts"

/**
 * `member`: one person in one {@link organization}, optionally linked to a {@link user}.
 *
 * @category models
 */
export const member = sqliteTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id),
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: text("role").notNull(),
    createdAt: date("createdAt").notNull(),
    removedAt: text("removedAt"),
    definedRole: text("definedRole")
  },
  (t) => [
    ...authChecks({ table: "member", columns: t }),
    unique().on(t.organizationId, t.id),
    uniqueIndex("member_organizationId_userId_uidx").on(t.organizationId, t.userId),
    index("member_userId_idx").on(t.userId),
    index("member_userId_createdAt_idx").on(t.userId, t.createdAt)
  ]
)
