/**
 * The stored columns and constraints of `importOutcome`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The outcome of one source row or split part, with the reason and attribution.
 *
 * @category tables
 */
export const importOutcome = sqliteTable(
  "importOutcome",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    rowNumber: integer("rowNumber").notNull(),
    part: integer("part").notNull().default(0),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    outcome: text("outcome").notNull(),
    reason: text("reason").notNull(),
    decidedBy: text("decidedBy"),
    decidedByName: text("decidedByName"),
    reasonFormat: text("reasonFormat")
  },
  (t) => [
    ...catalogChecks({ table: "importOutcome", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.rowNumber, t.part] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    check(
      "importOutcome_outcome_known",
      sql`${t.outcome} IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')`
    ),
    check("importOutcome_decidedBy_known", sql`${t.decidedBy} IN ('Person', 'Nobody')`)
  ]
)
