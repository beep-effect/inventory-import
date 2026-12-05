/**
 * The stored columns and constraints of `importDraftFact`.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { check, foreignKey, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { importDraft } from "./ImportDraft.table.ts"
import { catalogChecks } from "./internal/catalogChecks.ts"

/**
 * A fact or act recorded at an event's position in the draft journal.
 *
 * @category tables
 */
export const importDraftFact = sqliteTable(
  "importDraftFact",
  {
    organizationId: text("organizationId").notNull(),
    importId: text("importId").notNull(),
    kind: text("kind").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull(),
    position: integer("position").notNull(),
    payload: text("payload").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "importDraftFact", columns: t }),
    primaryKey({ columns: [t.organizationId, t.importId, t.kind, t.stream, t.seq, t.position] }),
    foreignKey({
      columns: [t.organizationId, t.importId],
      foreignColumns: [importDraft.organizationId, importDraft.id]
    }),
    check("importDraftFact_kind_known", sql`${t.kind} IN ('Fact', 'Act')`)
  ]
)
