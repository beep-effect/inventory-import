/**
 * The stored columns and constraints of `itemRow`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An item projection's current record and version, keyed by organization and item instance.
 *
 * @category models
 */
export const itemRow = sqliteTable(
  "itemRow",
  {
    organizationId: text("organizationId").notNull(),
    item: text("item").notNull(),
    createdBy: text("createdBy").notNull(),
    importId: text("importId").notNull(),
    confirm: text("confirm").notNull(),
    sourceRow: integer("sourceRow").notNull(),
    sourcePart: integer("sourcePart").notNull(),
    fields: text("fields").notNull(),
    version: text("version").notNull(),
    aisle: text("aisle").notNull().default(""),
    createdAt: text("createdAt").notNull(),
    revision: integer("revision").notNull().default(1),
    changedById: text("changedById"),
    changedBy: text("changedBy"),
    changedAt: text("changedAt")
  },
  (t) => [
    ...catalogChecks({ table: "itemRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.item] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    // The Items page's reads go through the record's SKU, read out of the record as `ItemPagesD1` reads it, so a
    // page by SKU either way is a walk of this index, not a sort.
    index("itemRow_org_sku").on(t.organizationId, sql`json_extract(${t.fields}, '$.sku') COLLATE NOCASE`, t.item),
    // What an import created, as its view and its take-back read it, without reading every item stored.
    index("itemRow_import").on(t.organizationId, t.importId),
    check("itemRow_sourceRow_count", sql`${t.sourceRow} >= 1`),
    check("itemRow_sourcePart_count", sql`${t.sourcePart} >= 0`)
  ]
)
