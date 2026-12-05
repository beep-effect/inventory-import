/**
 * The stored columns and constraints of `confirmPlan`. The migration fills an absent generation with a trigger.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The first plan staged for a confirm command, with its generation and expiry state.
 *
 * @category models
 */
export const confirmPlan = sqliteTable(
  "confirmPlan",
  {
    organizationId: text("organizationId").notNull(),
    commandId: text("commandId").notNull(),
    importId: text("importId").notNull(),
    stagedAt: integer("stagedAt").notNull(),
    seen: integer("seen").notNull(),
    shown: text("shown").notNull(),
    planAt: integer("planAt").notNull(),
    digest: text("digest").notNull(),
    generation: text("generation"),
    kept: integer("kept").notNull().default(0)
  },
  (t) => [
    ...catalogChecks({ table: "confirmPlan", columns: t }),
    primaryKey({ columns: [t.organizationId, t.commandId] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("confirmPlanExpiry")
      .on(t.organizationId, t.stagedAt, t.commandId)
      .where(sql`${t.kept} = 0`),
    check("confirmPlan_stagedAt_count", sql`${t.stagedAt} >= 0`),
    check("confirmPlan_kept_bit", sql`${t.kept} IN (0, 1)`)
  ]
)
