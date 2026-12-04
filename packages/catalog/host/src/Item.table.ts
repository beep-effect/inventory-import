/**
 * The stored columns and constraints of `item`. Search triggers maintain its full-text index.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { importBatch } from "./ImportBatch.table.ts"
import { importDraft } from "./ImportDraft.table.ts"

/**
 * An organization's stock item, including its file origin, revision and last editor.
 *
 * @category tables
 */
export const item = sqliteTable(
  "item",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    sku: text("sku").notNull(),
    skuKey: text("skuKey").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    category: text("category").notNull(),
    uom: text("uom").notNull(),
    unitCost: text("unitCost").notNull(),
    quantityOnHand: integer("quantityOnHand").notNull().default(0),
    reorderPoint: integer("reorderPoint"),
    isActive: integer("isActive").notNull().default(1),
    lotTracked: integer("lotTracked").notNull().default(0),
    tags: text("tags").notNull().default("[]"),
    firstReceivedOn: text("firstReceivedOn"),
    discontinuedOn: text("discontinuedOn"),
    dimensions: text("dimensions"),
    vendors: text("vendors").notNull().default("[]"),
    importId: text("importId").notNull(),
    batchId: text("batchId").notNull(),
    sourceRow: integer("sourceRow").notNull(),
    sourcePart: integer("sourcePart").notNull().default(0),
    createdById: text("createdById").notNull(),
    createdBy: text("createdBy").notNull(),
    createdAt: text("createdAt").notNull(),
    revision: integer("revision").notNull().default(1),
    updatedById: text("updatedById"),
    updatedBy: text("updatedBy"),
    updatedAt: text("updatedAt"),
    // Added after the table held rows, so it stands last, as ALTER TABLE ADD put it; null for an item without one.
    aisleLabel: text("aisleLabel")
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.updatedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId, t.createdById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.batchId],
      foreignColumns: [importBatch.organizationId, importBatch.id]
    }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("item_org_sku").on(t.organizationId, sql`${t.sku} COLLATE NOCASE`, t.id),
    index("item_batch").on(t.organizationId, t.batchId, t.sourceRow, t.sourcePart),
    index("item_import").on(t.organizationId, t.importId, t.sourceRow, t.sourcePart),
    unique().on(t.organizationId, t.skuKey),
    check("item_sku_format", sql`${t.sku} GLOB '[A-Z][A-Z][A-Z]-[0-9][0-9][0-9][0-9]'`),
    check("item_skuKey_matches", sql`${t.skuKey} = ${t.sku}`),
    check(
      "item_category_known",
      sql`${t.category} IN ('RawMaterials', 'Components', 'FinishedGoods', 'Packaging', 'Supplies')`
    ),
    check("item_uom_known", sql`${t.uom} IN ('EA', 'BX', 'KG', 'M', 'L')`),
    check(
      "item_unitCost_decimal",
      sql`typeof(${t.unitCost}) = 'text' AND ${t.unitCost} NOT GLOB '*[^0-9.]*' AND (
    (instr(${t.unitCost}, '.') = 0 AND length(${t.unitCost}) BETWEEN 1 AND 12)
    OR (instr(${t.unitCost}, '.') BETWEEN 2 AND 13 AND instr(substr(${t.unitCost}, instr(${t.unitCost}, '.') + 1), '.') = 0
      AND length(${t.unitCost}) - instr(${t.unitCost}, '.') BETWEEN 1 AND 4))`
    ),
    check("item_quantityOnHand_count", sql`${t.quantityOnHand} >= 0`),
    check("item_reorderPoint_count", sql`${t.reorderPoint} IS NULL OR ${t.reorderPoint} >= 0`),
    check("item_isActive_bit", sql`${t.isActive} IN (0, 1)`),
    check("item_lotTracked_bit", sql`${t.lotTracked} IN (0, 1)`),
    check("item_revision_count", sql`${t.revision} >= 1`),
    check("item_discontinuedOn_inactive", sql`${t.discontinuedOn} IS NULL OR ${t.isActive} = 0`)
  ]
)
