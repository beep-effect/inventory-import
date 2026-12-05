/**
 * The stored columns and constraints of `importOutcomeRow`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The latest projected outcome for a source row and part.
 *
 * @category tables
 */
export const importOutcomeRow = sqliteTable(
  "importOutcomeRow",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    rowNumber: integer("rowNumber").notNull(),
    part: integer("part").notNull(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    outcome: text("outcome").notNull(),
    reason: text("reason").notNull(),
    decidedBy: text("decidedBy").notNull(),
    reasonFormat: text("reasonFormat")
  },
  (t) => [
    ...catalogChecks({ table: "importOutcomeRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.rowNumber, t.part] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    check("importOutcomeRow_rowNumber_count", sql`${t.rowNumber} >= 1`),
    check("importOutcomeRow_part_count", sql`${t.part} >= 0`),
    check(
      "importOutcomeRow_outcome_known",
      sql`${t.outcome} IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')`
    )
  ]
)
