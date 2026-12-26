/**
 * The stored columns and constraints of `itemRowCopy`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A version saved by the item projection at a replacement's stream position.
 *
 * @category models
 */
export const itemRowCopy = sqliteTable(
  "itemRowCopy",
  {
    organizationId: text("organizationId").notNull(),
    item: text("item").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull(),
    importId: text("importId").notNull(),
    confirm: text("confirm").notNull(),
    replacedById: text("replacedById").notNull(),
    fields: text("fields").notNull(),
    version: text("version").notNull(),
    replacedBy: text("replacedBy").notNull(),
    restored: integer("restored").notNull().default(0),
    changedById: text("changedById"),
    changedBy: text("changedBy"),
    changedAt: text("changedAt")
  },
  (t) => [
    ...catalogChecks({ table: "itemRowCopy", columns: t }),
    primaryKey({ columns: [t.organizationId, t.item, t.stream, t.seq] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("itemRowCopy_restoring").on(t.organizationId, t.item, t.importId, t.restored, t.replacedBy),
    // What an import replaced and no take-back put back, as its view and its take-back read it.
    index("itemRowCopy_import").on(t.organizationId, t.importId, t.restored),
    check("itemRowCopy_restored_bit", sql`${t.restored} IN (0, 1)`)
  ]
)
