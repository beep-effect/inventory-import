/**
 * The stored columns and constraints of `confirmPlanPiece`. Its cascading foreign key is initially deferred by the migration.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { confirmPlan } from "./ConfirmPlan.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An ordered piece of a confirm's staged rows or replacements.
 *
 * @category models
 */
export const confirmPlanPiece = sqliteTable(
  "confirmPlanPiece",
  {
    organizationId: text("organizationId").notNull(),
    commandId: text("commandId").notNull(),
    kind: text("kind").notNull(),
    position: integer("position").notNull(),
    payload: text("payload").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "confirmPlanPiece", columns: t }),
    primaryKey({ columns: [t.organizationId, t.commandId, t.kind, t.position] }),
    foreignKey({
      columns: [t.organizationId, t.commandId],
      foreignColumns: [confirmPlan.organizationId, confirmPlan.commandId]
    }).onDelete("cascade"),
    check("confirmPlanPiece_kind_known", sql`${t.kind} IN ('Rows', 'Replacements')`),
    check("confirmPlanPiece_position_count", sql`${t.position} >= 0`)
  ]
)
