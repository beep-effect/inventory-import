/**
 * The stored columns and constraints of `importUpload`.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { actorKeys } from "./internal/organizationLinks.ts"

/**
 * An unfinished upload's header, expected chunks and idempotency key.
 *
 * @category models
 */
export const importUpload = sqliteTable(
  "importUpload",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    actorId: text("actorId").notNull(),
    actorName: text("actorName").notNull(),
    requestKey: text("requestKey").notNull(),
    fileName: text("fileName").notNull(),
    headJson: text("headJson").notNull(),
    rowCount: integer("rowCount").notNull(),
    chunkCount: integer("chunkCount").notNull(),
    createdAt: text("createdAt").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importUpload", columns: t }),
    ...actorKeys(t),
    index("importUpload_org").on(t.organizationId, t.createdAt),
    unique().on(t.organizationId, t.actorId, t.requestKey)
  ]
)
