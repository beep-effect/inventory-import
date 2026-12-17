/**
 * The stored columns and constraints of `importSuggestion`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, real, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { draftLinks } from "./internal/draftLinks.ts"

/**
 * A proposed change to a row or a column, with its source, confidence, and optional probability score.
 *
 * @category models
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
    basisFormat: text("basisFormat"),
    score: real("score")
  },
  (t) => [
    ...catalogChecks({ table: "importSuggestion", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.askedById], foreignColumns: [member.organizationId, member.id] }),
    ...draftLinks(t),
    unique().on(t.organizationId, t.importId, t.rowId, t.field),
    check("importSuggestion_kind_known", sql`${t.kind} IN ('Name', 'Category', 'Column')`),
    check("importSuggestion_madeBy_known", sql`${t.madeBy} IN ('Model', 'Rule')`),
    check("importSuggestion_confidence_known", sql`${t.confidence} IN ('Medium', 'Low')`),
    check("importSuggestion_score_probability", sql`${t.score} IS NULL OR (${t.score} >= 0 AND ${t.score} <= 1)`)
  ]
)
