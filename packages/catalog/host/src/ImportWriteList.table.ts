/**
 * The stored columns and constraints of `importWriteList`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { draftLinks } from "./internal/draftLinks.ts"

/**
 * One piece of a list staged for an atomic import write.
 *
 * @category models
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
    ...draftLinks(t),
    check("importWriteList_list_known", sql`${t.list} IN ('Sets', 'Clears', 'Keys', 'Items', 'Created', 'Suggestions')`)
  ]
)
