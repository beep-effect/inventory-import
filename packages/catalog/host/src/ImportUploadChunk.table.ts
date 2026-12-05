/**
 * The stored columns and constraints of `importUploadChunk`.
 *
 * @packageDocumentation
 */

import { foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { importUpload } from "./ImportUpload.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An ordered chunk of file rows awaiting completion of its upload.
 *
 * @category models
 */
export const importUploadChunk = sqliteTable(
  "importUploadChunk",
  {
    organizationId: text("organizationId").notNull(),
    uploadId: text("uploadId").notNull(),
    seq: integer("seq").notNull(),
    rowCount: integer("rowCount").notNull(),
    rowsJson: text("rowsJson").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importUploadChunk", columns: t }),
    primaryKey({ columns: [t.organizationId, t.uploadId, t.seq] }),
    foreignKey({
      columns: [t.organizationId, t.uploadId],
      foreignColumns: [importUpload.organizationId, importUpload.id]
    }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })
  ]
)
