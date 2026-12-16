/**
 * The stored columns and constraints of `importBatch`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { draftLinks } from "./internal/draftLinks.ts"
import { confirmedColumns } from "./internal/sharedColumns.ts"

/**
 * A legacy confirm and its counts, including the take-back when one has run, and whether the server finished that
 * take-back late, after its request was cut off between the catalog's model and D1 (`takenBackLate`, 0 or 1).
 *
 * @category models
 */
export const importBatch = sqliteTable(
  "importBatch",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    ...confirmedColumns(),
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
    takenBackLate: integer("takenBackLate").notNull().default(0),
    locale: text("locale"),
    catalogHash: text("catalogHash"),
    confirmedOperator: text("confirmedOperator")
  },
  (t) => [
    ...catalogChecks({ table: "importBatch", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.takenBackById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId, t.confirmedById], foreignColumns: [member.organizationId, member.id] }),
    ...draftLinks(t),
    index("importBatch_takeBack").on(t.organizationId, t.takeBackId),
    index("importBatch_import").on(t.organizationId, t.importId, t.confirmedAt),
    check("importBatch_takeBackId_together", sql`(${t.takeBackId} IS NULL) = (${t.takenBackAt} IS NULL)`)
  ]
)
