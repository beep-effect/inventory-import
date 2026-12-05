/**
 * The stored columns and constraints of `importChangeRow`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The change projection's record of a field that differed from the file.
 *
 * @category models
 */
export const importChangeRow = sqliteTable(
  "importChangeRow",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    batch: text("batch").notNull(),
    rowNumber: integer("rowNumber").notNull(),
    part: integer("part").notNull(),
    sku: text("sku").notNull(),
    field: text("field").notNull(),
    how: text("how").notNull(),
    change: text("change").notNull(),
    decidedByName: text("decidedByName"),
    at: text("at").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importChangeRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.batch, t.rowNumber, t.part, t.field] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importChangeRow_import").on(t.organizationId, t.importId, t.how),
    check("importChangeRow_rowNumber_count", sql`${t.rowNumber} >= 1`),
    check("importChangeRow_part_count", sql`${t.part} >= 0`)
  ]
)
