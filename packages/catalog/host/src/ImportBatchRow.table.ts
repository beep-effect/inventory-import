/**
 * The stored columns and constraints of `importBatchRow`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A projected confirm, with counts populated when the item write or take-back finishes.
 *
 * @category models
 */
export const importBatchRow = sqliteTable(
  "importBatchRow",
  {
    organizationId: text("organizationId").notNull(),
    id: text("id").notNull(),
    importId: text("importId").notNull(),
    confirmedById: text("confirmedById").notNull(),
    confirmedByName: text("confirmedByName").notNull(),
    confirmedAt: text("confirmedAt").notNull(),
    created: integer("created"),
    updated: integer("updated"),
    already: integer("already"),
    notImported: integer("notImported"),
    takeBackId: text("takeBackId"),
    takeBackChange: integer("takeBackChange"),
    takenBackById: text("takenBackById"),
    takenBackByName: text("takenBackByName"),
    takenBackAt: text("takenBackAt"),
    removed: integer("removed"),
    restored: integer("restored"),
    kept: integer("kept"),
    confirmedOperator: text("confirmedOperator"),
    takenBackOperator: text("takenBackOperator")
  },
  (t) => [
    ...catalogChecks({ table: "importBatchRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importBatchRow_import").on(t.organizationId, t.importId, t.confirmedAt),
    index("importBatchRow_unwritten")
      .on(t.organizationId, t.importId)
      .where(sql`${t.created} IS NULL`),
    check("importBatchRow_created_count", sql`${t.created} >= 0`),
    check("importBatchRow_updated_count", sql`${t.updated} >= 0`),
    check("importBatchRow_already_count", sql`${t.already} >= 0`),
    check("importBatchRow_notImported_count", sql`${t.notImported} >= 0`),
    check("importBatchRow_removed_count", sql`${t.removed} >= 0`),
    check("importBatchRow_restored_count", sql`${t.restored} >= 0`),
    check("importBatchRow_kept_count", sql`${t.kept} >= 0`),
    check(
      "importBatchRow_created_together",
      sql`(${t.created} IS NULL) = (${t.updated} IS NULL) AND (${t.created} IS NULL) = (${t.already} IS NULL)
    AND (${t.created} IS NULL) = (${t.notImported} IS NULL)`
    ),
    check(
      "importBatchRow_takeBackId_together",
      sql`(${t.takeBackId} IS NULL) = (${t.takenBackAt} IS NULL) AND (${t.takeBackId} IS NULL) = (${t.takeBackChange} IS NULL)`
    ),
    check(
      "importBatchRow_removed_together",
      sql`(${t.removed} IS NULL) = (${t.restored} IS NULL) AND (${t.removed} IS NULL) = (${t.kept} IS NULL)
    AND (${t.takeBackId} IS NOT NULL OR ${t.removed} IS NULL)`
    )
  ]
)
