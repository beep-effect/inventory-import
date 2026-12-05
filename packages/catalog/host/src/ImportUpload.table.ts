/**
 * The stored columns and constraints of `importUpload`.
 *
 * @packageDocumentation
 */

import { foreignKey, index, integer, primaryKey, sqliteTable, text, unique } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An unfinished upload's header, expected chunks and idempotency key.
 *
 * @category tables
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
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.actorId], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importUpload_org").on(t.organizationId, t.createdAt),
    unique().on(t.organizationId, t.actorId, t.requestKey)
  ]
)
