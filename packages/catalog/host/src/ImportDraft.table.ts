/**
 * The stored columns and constraints of `importDraft`.
 *
 * @packageDocumentation
 */

import { desc, sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { actorKeys } from "./internal/organizationLinks.ts"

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
    needsAtStart: integer("needsAtStart").notNull().default(0),
    choicesJson: text("choicesJson").notNull().default("[]"),
    createdAt: text("createdAt").notNull(),
    movesJson: text("movesJson").notNull().default("[]"),
    takenBackJson: text("takenBackJson").notNull().default("[]"),
    draftUploadJson: text("draftUploadJson"),
    draftChange: integer("draftChange").notNull().default(0),
    draftStanding: text("draftStanding").notNull().default("Open")
  },
  (t) => [
    ...catalogChecks({ table: "importDraft", columns: t }),
    ...actorKeys(t),
    // The walk of the import lists: an organization's drafts of one standing, the newest first.
    index("importDraft_standing").on(t.organizationId, t.draftStanding, desc(t.createdAt)),
    check("importDraft_draftStanding_known", sql`${t.draftStanding} IN ('Open', 'Imported', 'TakenBack', 'Removed')`)
  ]
)
