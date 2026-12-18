/**
 * The stored columns and constraints of {@link accessProjectionMarker}.
 *
 * @packageDocumentation
 */

import { foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "./Organization.table.ts"
import { markerChecks } from "./internal/markerChecks.ts"

/**
 * An event already applied by an access projection for one {@link organization}. Recording it prevents
 * duplicate writes.
 *
 * **Details**
 *
 * One row per event a projection applied, keyed by the organization, the projection's name, and the event's stream
 * and number. `MemberRows` writes it last in each batch, and every other statement of the batch is conditional on its
 * absence. Catalog's `projectionMarker` is not shared: its rows carry an import, and catalog's host depends on this
 * one, not the reverse.
 *
 * @category models
 */
export const accessProjectionMarker = sqliteTable(
  "accessProjectionMarker",
  {
    organizationId: text("organizationId").notNull(),
    projection: text("projection").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull()
  },
  (t) => [
    ...markerChecks(t),
    primaryKey({ columns: [t.organizationId, t.projection, t.stream, t.seq] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })
  ]
)
