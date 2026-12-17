/**
 * The stored columns and constraints of `knowledgeProjectionMarker`: one row for each event a knowledge projection
 * applied. Its insert is the guard of a projection's batch, so its key and its NOT NULL event number must stay.
 *
 * @packageDocumentation
 */

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { knowledgeChecks } from "./internal/knowledgeChecks.ts"

/**
 * An event a knowledge projection applied, keyed by the projection's name and the event's stream and number.
 *
 * **Details**
 *
 * Each batch that writes a projection's row inserts the event's marker last, its number read back from the row the
 * batch wrote. D1 runs a conditional update that matches no row as a success, so the guard is this insert instead: when
 * the row was not written, the number is NULL and the batch fails on the column's NOT NULL; when the event was applied
 * already, the batch fails on the key.
 *
 * @category models
 */
export const knowledgeProjectionMarker = sqliteTable(
  "knowledgeProjectionMarker",
  {
    projection: text("projection").notNull(),
    stream: text("stream").notNull(),
    seq: integer("seq").notNull()
  },
  (t) => [
    ...knowledgeChecks({ table: "knowledgeProjectionMarker", columns: t }),
    primaryKey({ columns: [t.projection, t.stream, t.seq] })
  ]
)
