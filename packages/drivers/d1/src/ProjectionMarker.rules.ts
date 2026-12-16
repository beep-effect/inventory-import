/**
 * The condition a projection's write on D1 is under: the marker of the event it comes from is not there yet. Every
 * projection that writes D1 leaves one marker row per event it applied, keyed by the organization, the projection's
 * name, and the event's stream and number, in the same batch as its other statements, so an event handed twice writes
 * once. Each context keeps its own marker table; this reads any table with those four columns.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, eq, notExists, sql } from "drizzle-orm"
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"

import type { DrizzleBuilders } from "./Drizzle.service.ts"

/** A marker table: any table whose rows are keyed by these four columns. */
type MarkerTable = SQLiteTable & {
  readonly organizationId: AnySQLiteColumn
  readonly projection: AnySQLiteColumn
  readonly stream: AnySQLiteColumn
  readonly seq: AnySQLiteColumn
}

/**
 * The marker row of one event a projection applied, as a condition on `table`: its organization, the projection's
 * name, and the event's stream and number.
 *
 * **When to use**
 *
 * To ask before a batch whether its event was applied already, so a write handed again reads nothing it would need
 * only to write.
 *
 * **Example** (Read whether an event was applied)
 *
 * ```ts
 * import { sql } from "drizzle-orm"
 * import { integer, primaryKey, QueryBuilder, sqliteTable, text } from "drizzle-orm/sqlite-core"
 * import { markerOf } from "@beep/d1/ProjectionMarker"
 *
 * const marker = sqliteTable(
 *   "marker",
 *   {
 *     organizationId: text("organizationId").notNull(),
 *     projection: text("projection").notNull(),
 *     stream: text("stream").notNull(),
 *     seq: integer("seq").notNull()
 *   },
 *   (t) => [primaryKey({ columns: [t.organizationId, t.projection, t.stream, t.seq] })]
 * )
 * const read = new QueryBuilder()
 *   .select({ one: sql`1` })
 *   .from(marker)
 *   .where(
 *     markerOf({
 *       table: marker,
 *       projection: "MemberRows",
 *       at: { organizationId: "org_1", place: { stream: "Organization/org_1", seq: 2 } }
 *     })
 *   )
 * read.toSQL().params // => ["org_1", "MemberRows", "Organization/org_1", 2]
 * ```
 *
 * @category predicates
 */
export const markerOf = ({
  table,
  projection,
  at
}: {
  readonly table: MarkerTable
  readonly projection: string
  readonly at: {
    readonly organizationId: string
    readonly place: { readonly stream: string; readonly seq: number }
  }
}): SQL | undefined =>
  and(
    eq(table.organizationId, at.organizationId),
    eq(table.projection, projection),
    eq(table.stream, at.place.stream),
    eq(table.seq, at.place.seq)
  )

/**
 * The condition that a projection has not applied an event yet: no marker of it in `table`.
 *
 * **Details**
 *
 * Put it on every statement of the event's batch but the marker's own insert, which comes last. D1 runs a batch as
 * one transaction, so a batch handed again after it landed writes nothing, and one handed again after it failed
 * writes whole.
 *
 * **Example** (Write a row only once per event)
 *
 * ```ts
 * import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"
 * import type { DrizzleBuilders } from "@beep/d1/Drizzle"
 * import { unmarked } from "@beep/d1/ProjectionMarker"
 *
 * const marker = sqliteTable(
 *   "marker",
 *   {
 *     organizationId: text("organizationId").notNull(),
 *     projection: text("projection").notNull(),
 *     stream: text("stream").notNull(),
 *     seq: integer("seq").notNull()
 *   },
 *   (t) => [primaryKey({ columns: [t.organizationId, t.projection, t.stream, t.seq] })]
 * )
 *
 * export const fresh = (db: DrizzleBuilders) =>
 *   unmarked({
 *     db,
 *     table: marker,
 *     projection: "MemberRows",
 *     at: { organizationId: "org_1", place: { stream: "Organization/org_1", seq: 2 } }
 *   })
 * ```
 *
 * @category predicates
 */
export const unmarked = ({
  db,
  table,
  projection,
  at
}: {
  readonly db: DrizzleBuilders
  readonly table: MarkerTable
  readonly projection: string
  readonly at: {
    readonly organizationId: string
    readonly place: { readonly stream: string; readonly seq: number }
  }
}): SQL =>
  notExists(
    db
      .select({ one: sql`1` })
      .from(table)
      .where(markerOf({ table, projection, at }))
  )

/**
 * The columns a marker table is keyed by, in its key's order: the target of the marker's insert, so a marker already
 * there is left as it is.
 *
 * **Example** (The conflict target of a marker's insert)
 *
 * ```ts
 * import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"
 * import { markerKey } from "@beep/d1/ProjectionMarker"
 *
 * const marker = sqliteTable(
 *   "marker",
 *   {
 *     organizationId: text("organizationId").notNull(),
 *     projection: text("projection").notNull(),
 *     stream: text("stream").notNull(),
 *     seq: integer("seq").notNull()
 *   },
 *   (t) => [primaryKey({ columns: [t.organizationId, t.projection, t.stream, t.seq] })]
 * )
 *
 * markerKey(marker).length // => 4
 * ```
 *
 * @category getters
 */
export const markerKey = (table: MarkerTable): [AnySQLiteColumn, AnySQLiteColumn, AnySQLiteColumn, AnySQLiteColumn] => [
  table.organizationId,
  table.projection,
  table.stream,
  table.seq
]
