/**
 * Each organization has at most one Discord destination for import notices.
 *
 * @packageDocumentation
 */

import { foreignKey, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { organizationLink } from "./internal/organizationLinks.ts"

/**
 * The current channel and the administrator who last saved it.
 *
 * @category models
 */
export const teamChannel = sqliteTable(
  "teamChannel",
  {
    organizationId: text("organizationId").notNull(),
    channelId: text("channelId").notNull(),
    setBy: text("setBy").notNull(),
    setAt: text("setAt").notNull()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId] }),
    ...catalogChecks({ table: "teamChannel", columns: t }),
    organizationLink(t),
    foreignKey({ columns: [t.organizationId, t.setBy], foreignColumns: [member.organizationId, member.id] })
  ]
)
