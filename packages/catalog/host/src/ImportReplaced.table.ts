/**
 * The stored columns and constraints of `importReplaced`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { importBatch } from "./ImportBatch.table.ts"
import { importDraft } from "./ImportDraft.table.ts"
import { item } from "./Item.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An item's earlier values and revisions, kept so a take-back can restore them.
 *
 * @category tables
 */
export const importReplaced = sqliteTable(
  "importReplaced",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    batchId: text("batchId").notNull(),
    itemId: text("itemId").notNull(),
    sourceRow: integer("sourceRow").notNull(),
    sourcePart: integer("sourcePart").notNull().default(0),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category").notNull(),
    uom: text("uom").notNull(),
    unitCost: text("unitCost").notNull(),
    quantityOnHand: integer("quantityOnHand").notNull(),
    reorderPoint: integer("reorderPoint"),
    isActive: integer("isActive").notNull(),
    lotTracked: integer("lotTracked").notNull(),
    tags: text("tags").notNull(),
    firstReceivedOn: text("firstReceivedOn"),
    discontinuedOn: text("discontinuedOn"),
    dimensions: text("dimensions"),
    vendors: text("vendors").notNull(),
    revision: integer("revision").notNull(),
    updatedById: text("updatedById"),
    updatedBy: text("updatedBy"),
    updatedAt: text("updatedAt"),
    revisionAfter: integer("revisionAfter").notNull(),
    restored: integer("restored").notNull().default(0)
  },
  (t) => [
    ...catalogChecks({ table: "importReplaced", columns: t }),
    primaryKey({ columns: [t.organizationId, t.batchId, t.itemId] }),
    foreignKey({ columns: [t.organizationId, t.itemId], foreignColumns: [item.organizationId, item.id] }).onDelete(
      "cascade"
    ),
    foreignKey({ columns: [t.organizationId, t.updatedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.batchId],
      foreignColumns: [importBatch.organizationId, importBatch.id]
    }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importReplaced_item").on(t.organizationId, t.itemId),
    index("importReplaced_import").on(t.organizationId, t.importId),
    check(
      "importReplaced_unitCost_decimal",
      sql`typeof(${t.unitCost}) = 'text' AND ${t.unitCost} NOT GLOB '*[^0-9.]*' AND (
    (instr(${t.unitCost}, '.') = 0 AND length(${t.unitCost}) BETWEEN 1 AND 12)
    OR (instr(${t.unitCost}, '.') BETWEEN 2 AND 13 AND instr(substr(${t.unitCost}, instr(${t.unitCost}, '.') + 1), '.') = 0
      AND length(${t.unitCost}) - instr(${t.unitCost}, '.') BETWEEN 1 AND 4))`
    ),
    check("importReplaced_restored_bit", sql`${t.restored} IN (0, 1)`)
  ]
)
