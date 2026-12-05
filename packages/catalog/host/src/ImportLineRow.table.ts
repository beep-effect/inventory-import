/**
 * The stored columns and constraints of `importLineRow`.
 *
 * @packageDocumentation
 */

import { desc } from "drizzle-orm"
import { foreignKey, index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * An activity line the batch projection wrote for a confirm or take-back.
 *
 * @category tables
 */
export const importLineRow = sqliteTable(
  "importLineRow",
  {
    organizationId: text("organizationId").notNull(),
    id: text("id").notNull(),
    actorId: text("actorId").notNull(),
    actorName: text("actorName").notNull(),
    action: text("action").notNull(),
    detail: text("detail").notNull(),
    createdAt: text("createdAt").notNull(),
    fact: text("fact")
  },
  (t) => [
    ...catalogChecks({ table: "importLineRow", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importLineRow_createdAt").on(t.organizationId, desc(t.createdAt))
  ]
)
