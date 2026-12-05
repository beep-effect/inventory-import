/**
 * The stored columns and constraints of `importBatch`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A legacy confirm and its counts, including the take-back when one has run.
 *
 * @category tables
 */
export const importBatch = sqliteTable(
  "importBatch",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    confirmedById: text("confirmedById").notNull(),
    confirmedByName: text("confirmedByName").notNull(),
    confirmedAt: text("confirmedAt").notNull(),
    created: integer("created").notNull().default(0),
    updated: integer("updated").notNull().default(0),
    already: integer("already").notNull().default(0),
    notImported: integer("notImported").notNull().default(0),
    takeBackId: text("takeBackId"),
    takenBackById: text("takenBackById"),
    takenBackByName: text("takenBackByName"),
    takenBackAt: text("takenBackAt"),
    removed: integer("removed").notNull().default(0),
    restored: integer("restored").notNull().default(0),
    kept: integer("kept").notNull().default(0),
    locale: text("locale"),
    catalogHash: text("catalogHash")
  },
  (t) => [
    ...catalogChecks({ table: "importBatch", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.takenBackById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId, t.confirmedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importBatch_takeBack").on(t.organizationId, t.takeBackId),
    index("importBatch_import").on(t.organizationId, t.importId, t.confirmedAt),
    check("importBatch_takeBackId_together", sql`(${t.takeBackId} IS NULL) = (${t.takenBackAt} IS NULL)`)
  ]
)
