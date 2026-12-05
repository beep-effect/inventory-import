/**
 * The stored columns and constraints of `importWriteList`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * One piece of a list staged for an atomic import write.
 *
 * @category tables
 */
export const importWriteList = sqliteTable(
  "importWriteList",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    writeId: text("writeId").notNull(),
    list: text("list").notNull(),
    seq: integer("seq").notNull(),
    piece: text("piece").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importWriteList", columns: t }),
    primaryKey({ columns: [t.organizationId, t.writeId, t.list, t.seq] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    check("importWriteList_list_known", sql`${t.list} IN ('Sets', 'Clears', 'Keys', 'Items', 'Created', 'Suggestions')`)
  ]
)
