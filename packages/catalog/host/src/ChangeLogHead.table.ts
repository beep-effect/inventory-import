/**
 * Where each organization's change log stands, and which log it is.
 *
 * @packageDocumentation
 */

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { organizationLink } from "./internal/organizationLinks.ts"

/**
 * An organization's log: its random source id, its latest position and the last one its copy confirmed. A migration
 * that rebuilds `itemRow` gives every row a new source, since the triggers record nothing of a rebuild.
 *
 * @category models
 */
export const changeLogHead = sqliteTable(
  "changeLogHead",
  {
    organizationId: text("organizationId").notNull(),
    source: text("source").notNull(),
    position: integer("position").notNull(),
    acknowledged: integer("acknowledged").notNull()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId] }),
    ...catalogChecks({ table: "changeLogHead", columns: t }),
    organizationLink(t)
  ]
)
