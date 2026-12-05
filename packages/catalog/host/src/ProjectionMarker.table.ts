/**
 * The stored columns and constraints of `projectionMarker`.
 *
 * @packageDocumentation
 */

import { foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An event already applied by a projection, retained so redelivery can find its organization.
 *
 * @category models
 */
export const projectionMarker = sqliteTable(
  "projectionMarker",
  {
    organizationId: text("organizationId").notNull(),
    projection: text("projection").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull(),
    importId: text("importId").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "projectionMarker", columns: t }),
    primaryKey({ columns: [t.organizationId, t.projection, t.stream, t.seq] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("projectionMarker_import").on(t.organizationId, t.projection, t.importId)
  ]
)
