/**
 * The stored columns and constraints of `importFileRow`.
 *
 * @packageDocumentation
 */

import { foreignKey, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * The file name the batch projection uses in an import's activity lines.
 *
 * @category models
 */
export const importFileRow = sqliteTable(
  "importFileRow",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    fileName: text("fileName").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importFileRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })
  ]
)
