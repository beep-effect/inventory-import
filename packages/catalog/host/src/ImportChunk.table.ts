/**
 * The stored columns and constraints of `importChunk`.
 *
 * @packageDocumentation
 */

import { foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An ordered chunk of file rows belonging to a finished upload.
 *
 * @category tables
 */
export const importChunk = sqliteTable(
  "importChunk",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    seq: integer("seq").notNull(),
    rowsJson: text("rowsJson").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importChunk", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.seq] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })
  ]
)
