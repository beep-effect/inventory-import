/**
 * The stored columns and constraints of `importDraftTakenBack`.
 *
 * @packageDocumentation
 */

import { foreignKey, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A part of a decision taken back after its column match changed.
 *
 * @category models
 */
export const importDraftTakenBack = sqliteTable(
  "importDraftTakenBack",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    payload: text("payload").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importDraftTakenBack", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.payload] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    })
  ]
)
