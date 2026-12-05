/**
 * The stored columns and constraints of `importDraft`.
 *
 * @packageDocumentation
 */

import { desc, sql } from "drizzle-orm"
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A staged import's file header, review progress, column matches and projection state.
 *
 * @category models
 */
export const importDraft = sqliteTable(
  "importDraft",
  {
    id: text("id").notNull(),
    organizationId: text("organizationId").notNull(),
    actorId: text("actorId").notNull(),
    actorName: text("actorName").notNull(),
    fileName: text("fileName").notNull(),
    headJson: text("headJson").notNull(),
    rowCount: integer("rowCount").notNull(),
    status: text("status").notNull(),
    importedBy: text("importedBy"),
    importedAt: text("importedAt"),
    revision: integer("revision").notNull().default(0),
    needsAtStart: integer("needsAtStart").notNull().default(0),
    choicesJson: text("choicesJson").notNull().default("[]"),
    createdAt: text("createdAt").notNull(),
    movesJson: text("movesJson").notNull().default("[]"),
    takenBackJson: text("takenBackJson").notNull().default("[]"),
    takenBackFrom: integer("takenBackFrom").notNull().default(0),
    saves: integer("saves").notNull().default(0),
    draftUploadJson: text("draftUploadJson"),
    draftChange: integer("draftChange").notNull().default(0),
    draftStanding: text("draftStanding").notNull().default("Open")
  },
  (t) => [
    ...catalogChecks({ table: "importDraft", columns: t }),
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.actorId], foreignColumns: [member.organizationId, member.id] }),
    foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] }),
    index("importDraft_org").on(t.organizationId, t.status, desc(t.createdAt)),
    check("importDraft_status_known", sql`${t.status} IN ('Open', 'Imported', 'TakenBack')`),
    check("importDraft_draftStanding_known", sql`${t.draftStanding} IN ('Open', 'Imported', 'TakenBack', 'Removed')`)
  ]
)
