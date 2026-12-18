/**
 * The audit trail, `activity`, as the migrations store it: append-only, one line of who did what and when,
 * keyed by its {@link organization} and pointing at its {@link member} by `(organizationId, actorId)`.
 * `reference` came after the rest, so it is the last column.
 *
 * **Details**
 *
 * The check on `reference` is stored unnamed; it is declared here under the name a check takes, and the database is
 * not renamed until the checks ship.
 *
 * @packageDocumentation
 */

import { desc, sql } from "drizzle-orm"
import { check, foreignKey, index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "./Member.table.ts"
import { organization } from "./Organization.table.ts"
import { activityChecks } from "./internal/activityChecks.ts"

/**
 * `activity`: one line of the audit trail for an {@link organization}, attributed to a {@link member}.
 *
 * @category models
 */
export const activity = sqliteTable(
  "activity",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id),
    actorId: text("actorId").notNull(),
    actorName: text("actorName").notNull(),
    action: text("action").notNull(),
    detail: text("detail").notNull(),
    agent: text("agent"),
    createdAt: text("createdAt").notNull(),
    reference: text("reference"),
    fact: text("fact"),
    operator: text("operator"),
    pressId: text("pressId")
  },
  (t) => [
    ...activityChecks(t),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.actorId], foreignColumns: [member.organizationId, member.id] }),
    check(
      "activity_reference_trace",
      sql`${t.reference} IS NULL OR (length(${t.reference}) = 32 AND ${t.reference} NOT GLOB '*[^0-9a-f]*')`
    ),
    index("activity_org_createdAt").on(t.organizationId, desc(t.createdAt)),
    index("activity_org_press").on(t.organizationId, t.pressId)
  ]
)
