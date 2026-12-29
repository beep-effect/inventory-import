/**
 * The outbox of item changes. The triggers `itemRow_change_insert`, `itemRow_change_update` and
 * `itemRow_change_delete` write it in the statement that changes `itemRow`, so a change and its entry commit together.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { organizationLink } from "./internal/organizationLinks.ts"

/**
 * One change to a stored item, in commit order. A position is never given twice, also after its entry was pruned.
 *
 * @category models
 */
export const changeLogEntry = sqliteTable(
  "changeLogEntry",
  {
    position: integer("position").primaryKey({ autoIncrement: true }),
    organizationId: text("organizationId").notNull(),
    previousPosition: integer("previousPosition").notNull(),
    kind: text("kind").notNull(),
    fields: text("fields"),
    sku: text("sku")
  },
  (t) => [
    ...catalogChecks({ table: "changeLogEntry", columns: t }),
    organizationLink(t),
    // One organization's entries in order, which both a read and a prune walk.
    index("changeLogEntry_org_position").on(t.organizationId, t.position)
  ]
)
