/**
 * One named check for each column of an OAuth or JWKS table, so a write the column cannot store is refused by name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { sql } from "drizzle-orm"
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { check } from "drizzle-orm/sqlite-core"

const instant = (column: AnySQLiteColumn) =>
  sql`${column} IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', ${column}, '+0 days') IS ${column}`

const shape = (column: AnySQLiteColumn) =>
  sql`${column} IS NULL OR (typeof(${column}) = 'text' AND length(${column}) BETWEEN 1 AND 64 AND instr(${column}, char(0)) = 0 AND ${column} NOT GLOB '*[^A-Za-z0-9_-]*')`

const stored = (column: AnySQLiteColumn) => {
  const kind = column.getSQLType()
  if (kind === "integer" || kind === "bigint") return sql`${column} IS NULL OR typeof(${column}) = 'integer'`
  return sql`${column} IS NULL OR typeof(${column}) = 'text'`
}

/**
 * The named checks of one OAuth table: an identifier's shape, a moment's instant, or the column's stored type.
 *
 * @category getters
 */
export const oauthChecks = (source: {
  readonly table: string
  readonly columns: Readonly<Record<string, AnySQLiteColumn>>
}) =>
  A.map(R.toEntries(source.columns), ([name, column]) => {
    const { table } = source
    if (name === "id") return check(`${table}_${name}_shape`, shape(column))
    if (Str.endsWith("At")(name) || column.getSQLType() === "date")
      return check(`${table}_${name}_instant`, instant(column))
    const kind = column.getSQLType()
    const rule = kind === "integer" || kind === "bigint" ? "integer" : "text"
    return check(`${table}_${name}_${rule}`, stored(column))
  })
