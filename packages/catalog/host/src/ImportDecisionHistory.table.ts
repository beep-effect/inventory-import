/**
 * The stored columns and constraints of `importDecisionHistory`.
 *
 * @packageDocumentation
 */

import { desc } from "drizzle-orm"
import { foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * One decision-history entry with the member and change numbers used to find it.
 *
 * @category models
 */
export const importDecisionHistory = sqliteTable(
  "importDecisionHistory",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    position: integer("position").notNull(),
    memberId: text("memberId").notNull(),
    changeNumber: integer("changeNumber").notNull(),
    latestChange: integer("latestChange").notNull(),
    payload: text("payload").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importDecisionHistory", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.position] }),
    foreignKey({ columns: [t.organizationId, t.memberId], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    index("importDecisionHistory_undo").on(t.organizationId, t.importId, t.memberId, t.changeNumber, t.position),
    index("importDecisionHistory_steps").on(t.organizationId, t.importId, t.memberId, desc(t.latestChange), t.position)
  ]
)
