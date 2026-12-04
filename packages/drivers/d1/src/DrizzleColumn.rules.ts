/**
 * The two column types Better Auth's tables need that `drizzle-orm/sqlite-core` does not have: migration 0001 declares
 * its moments as `date` and `rateLimit.lastRequest` as `bigint`, and what is stored is ISO text and a number. Each is a
 * `customType` declared with that SQL type, so the tables, the snapshot drizzle-kit generates from them and every
 * existing database agree, and no auth table is rebuilt (decision 2026-12-03,
 * auth-date-and-bigint-columns-are-custom-types). A schema read back from a database is another matter: drizzle-kit's SQLite introspection names a stored `date` as
 * `numeric` and a `bigint` as `integer`, so a diff of these tables against an introspected database sees a type change
 * on every such column and would rebuild the table. The baseline is the generated snapshot, never a pull.
 *
 * The rule not to break: each column holds the row schema's encoded value (`D1Instant.Encoded` text, a number), so a
 * selected row decodes as today's rows do and the parity of tables with row schemas needs no exception. A `Date`
 * written to a `date` column (Better Auth's adapter passes one, for a write and for a `where`) is written as its ISO
 * text, so it is compared as the stored text is. This file imports only `drizzle-orm/sqlite-core`, never effect-d1, so
 * a table file and the site Worker's plain `drizzle-orm/d1` instance can use it.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"

import { customType } from "drizzle-orm/sqlite-core"

const dateColumn = customType<{ readonly data: string; readonly driverData: string }>({
  dataType: () => "date",
  toDriver: (value: string | Date): string => (P.isDate(value) ? value.toISOString() : value)
})

const bigintColumn = customType<{ readonly data: number; readonly driverData: number }>({
  dataType: () => "bigint"
})

/**
 * A `date` column, stored as ISO 8601 text in UTC (`D1Instant`'s form): reads give the stored text, and a `Date` given
 * to it is written as its ISO text.
 *
 * **Example** (Better Auth's session expiry)
 *
 * ```ts
 * import { sqliteTable } from "drizzle-orm/sqlite-core"
 * import { date } from "@beep/d1/DrizzleColumn"
 *
 * const session = sqliteTable("session", { expiresAt: date("expiresAt").notNull() })
 * session.expiresAt.mapToDriverValue("2026-11-22T10:00:00.000Z") // => "2026-11-22T10:00:00.000Z"
 * ```
 *
 * @category rules
 */
export const date = (name: string) => dateColumn(name)

/**
 * A `bigint` column, stored and read as a number: Better Auth's `rateLimit.lastRequest`, milliseconds since 1970.
 *
 * @category rules
 */
export const bigint = (name: string) => bigintColumn(name)
