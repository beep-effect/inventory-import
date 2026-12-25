/**
 * The stored columns and constraints of `importDecision`.
 *
 * @packageDocumentation
 */

import { foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { draftLinks } from "./internal/draftLinks.ts"

/**
 * The decision saved for one file row, and who made it.
 *
 * @category models
 */
export const importDecision = sqliteTable(
  "importDecision",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    rowId: text("rowId").notNull(),
    decisionJson: text("decisionJson").notNull(),
    decidedById: text("decidedById").notNull(),
    decidedByName: text("decidedByName").notNull(),
    updatedAt: text("updatedAt").notNull(),
    draftHolds: integer("draftHolds")
  },
  (t) => [
    ...catalogChecks({ table: "importDecision", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.rowId] }),
    foreignKey({ columns: [t.organizationId, t.decidedById], foreignColumns: [member.organizationId, member.id] }),
    ...draftLinks(t)
  ]
)
