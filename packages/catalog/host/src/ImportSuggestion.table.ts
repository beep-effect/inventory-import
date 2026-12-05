/**
 * The stored columns and constraints of `importSuggestion`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A proposed change to a row or a column, with its source and confidence.
 *
 * @category tables
 */
export const importSuggestion = sqliteTable(
  "importSuggestion",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    kind: text("kind").notNull(),
    rowId: text("rowId").notNull(),
    rowNumber: integer("rowNumber"),
    field: text("field").notNull(),
    fromValue: text("fromValue").notNull(),
    toValue: text("toValue").notNull(),
    columnIndex: integer("columnIndex"),
    madeBy: text("madeBy").notNull(),
    model: text("model"),
    confidence: text("confidence").notNull(),
    basis: text("basis").notNull(),
    askedById: text("askedById").notNull(),
    createdAt: text("createdAt").notNull(),
    basisFormat: text("basisFormat")
  },
  (t) => [
    ...catalogChecks({ table: "importSuggestion", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.askedById], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    unique().on(t.organizationId, t.importId, t.rowId, t.field),
    check("importSuggestion_kind_known", sql`${t.kind} IN ('Name', 'Category', 'Column')`),
    check("importSuggestion_madeBy_known", sql`${t.madeBy} IN ('Model', 'Rule')`),
    check("importSuggestion_confidence_known", sql`${t.confidence} IN ('Medium', 'Low')`)
  ]
)
