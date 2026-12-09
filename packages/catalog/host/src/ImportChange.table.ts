/**
 * The stored columns and constraints of `importChange`.
 *
 * @packageDocumentation
 */

import { desc, sql } from "drizzle-orm"
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { batchLinks } from "./internal/batchLinks.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * One changed field in a confirm, with its source and the decision that accepted it.
 *
 * @category models
 */
export const importChange = sqliteTable(
  "importChange",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    batchId: text("batchId").notNull(),
    rowNumber: integer("rowNumber").notNull(),
    part: integer("part").notNull().default(0),
    sku: text("sku").notNull(),
    field: text("field").notNull(),
    fromValue: text("fromValue").notNull(),
    toValue: text("toValue").notNull(),
    source: text("source").notNull(),
    decidedBy: text("decidedBy").notNull(),
    decidedByName: text("decidedByName"),
    how: text("how").notNull(),
    basis: text("basis"),
    confidence: text("confidence"),
    createdAt: text("createdAt").notNull(),
    basisFormat: text("basisFormat")
  },
  (t) => [
    ...catalogChecks({ table: "importChange", columns: t }),
    primaryKey({ columns: [t.organizationId, t.batchId, t.rowNumber, t.part, t.field] }),
    ...batchLinks(t),
    index("importChange_import").on(t.organizationId, t.importId),
    index("importChange_org").on(t.organizationId, desc(t.createdAt)),
    check("importChange_source_known", sql`${t.source} IN ('Rule', 'Model', 'Person')`),
    check("importChange_decidedBy_known", sql`${t.decidedBy} IN ('Person', 'Rule')`),
    check("importChange_confidence_known", sql`${t.confidence} IN ('High', 'Medium', 'Low')`)
  ]
)
