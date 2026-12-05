/**
 * The stored columns and constraints of `importDecision`.
 *
 * @packageDocumentation
 */

import { foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The decision saved for one file row, its author and save revisions.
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
    savedRevision: integer("savedRevision").notNull().default(0),
    lastSavedById: text("lastSavedById"),
    lastSavedRevision: integer("lastSavedRevision").notNull().default(0),
    draftHolds: integer("draftHolds")
  },
  (t) => [
    ...catalogChecks({ table: "importDecision", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.rowId] }),
    foreignKey({ columns: [t.organizationId, t.decidedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })
  ]
)
