/**
 * The stored columns and constraints of `importChunk`.
 *
 * @packageDocumentation
 */

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { draftLinks } from "./internal/draftLinks.ts"

/**
 * An ordered chunk of file rows belonging to a finished upload.
 *
 * @category models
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
    ...draftLinks(t)
  ]
)
