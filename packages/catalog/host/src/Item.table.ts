/**
 * The stored columns and constraints of `item`. Search triggers maintain its full-text index.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { batchLinks } from "./internal/batchLinks.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"
import { itemValueColumns } from "./internal/sharedColumns.ts"

// The characters JavaScript's `String.prototype.trim` removes (white space and line ends), as SQLite's `char` list.
const trimmedCharacters =
  "char(9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195, 8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, " +
  "8233, 8239, 8287, 12288, 65279)"

/**
 * An organization's stock item, including its file origin, revision and last editor.
 *
 * @category models
 */
export const item = sqliteTable(
  "item",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    sku: text("sku").notNull(),
    skuKey: text("skuKey").notNull(),
    ...itemValueColumns(),
    quantityOnHand: integer("quantityOnHand").notNull().default(0),
    reorderPoint: integer("reorderPoint"),
    isActive: integer("isActive").notNull().default(1),
    lotTracked: integer("lotTracked").notNull().default(0),
    tags: text("tags").notNull().default("[]"),
    firstReceivedOn: text("firstReceivedOn"),
    discontinuedOn: text("discontinuedOn"),
    dimensions: text("dimensions"),
    vendors: text("vendors").notNull().default("[]"),
    aisleLabel: text("aisleLabel"),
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
    shelfCode: text("shelfCode")
  },
  (t) => [
    ...catalogChecks({ table: "item", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.updatedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId, t.createdById], foreignColumns: [member.organizationId, member.id] }),
    ...batchLinks(t),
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
    check("item_discontinuedOn_inactive", sql`${t.discontinuedOn} IS NULL OR ${t.isActive} = 0`),
    // The label's `isTrimmed`: no character JavaScript's `trim` removes at either end, so every stored label decodes.
    check(
      "item_aisleLabel_trimmed",
      sql`${t.aisleLabel} IS NULL OR ${t.aisleLabel} = trim(${t.aisleLabel}, ${sql.raw(trimmedCharacters)})`
    ),
    check(
      "item_shelfCode_trimmed",
      sql`${t.shelfCode} IS NULL OR ${t.shelfCode} = trim(${t.shelfCode}, ${sql.raw(trimmedCharacters)})`
    )
  ]
)
