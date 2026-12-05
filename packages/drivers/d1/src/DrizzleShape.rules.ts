/**
 * A Drizzle table read into the shape a database stores (`@beep/d1/StoredTable`), so a host's test can compare its
 * table files with the database its migrations build (`D1Test.storedShape`): columns with their types, NOT NULL,
 * defaults and primary key; foreign keys with their actions; indexes with their parts, order and collation; unique
 * constraints; checks.
 *
 * **Details**
 *
 * The rule not to break: every piece of SQL is written as drizzle-kit writes it into a migration, through the SQLite
 * dialect with no table before a column, so what is compared is what drizzle-kit would make. Drizzle cannot declare a
 * `WITHOUT ROWID` table, so a declared table never is one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { SQL } from "drizzle-orm"
import { SQL as SqlChunk, is } from "drizzle-orm"
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteDialect, getTableConfig } from "drizzle-orm/sqlite-core"

import { IndexPart, StoredTable } from "./StoredTable.schema.ts"
import { partOf } from "./internal/indexPart.ts"
import { inOrder } from "./internal/shapeOrder.ts"
import { sqlText } from "./internal/sqlText.ts"

const dialect = new SQLiteDialect()

/** A piece of SQL as drizzle-kit writes it into a migration: no table before a column, every value written in. */
const writtenFor = (table: string) => (fragment: SQL) =>
  Str.replaceAll(`"${table}".`, "")(dialect.sqlToQuery(fragment, "indexes").sql)

/** A column's default as SQL text, as drizzle-kit writes it: SQL as written, a text quoted, a boolean 1 or 0. */
const defaultOf = (table: string) => (column: AnySQLiteColumn) => {
  const value: unknown = column.default
  if (is(value, SqlChunk)) return writtenFor(table)(value)
  if (P.isString(value)) return `'${Str.replaceAll("'", "''")(value)}'`
  if (P.isBoolean(value)) return value ? "1" : "0"
  if (P.isNumber(value) || P.isBigInt(value)) return `${value}`
  return null
}

/** What `table` declares, as read, before it is decoded. */
const declaredRead = (table: SQLiteTable) => {
  const config = getTableConfig(table)
  const sqlOf = writtenFor(config.name)
  const names = A.map(config.columns, (column) => column.name)
  const compositeKey = A.flatMap(config.primaryKeys, (key) => A.map(key.columns, (column) => column.name))
  return {
    table: config.name,
    columns: A.map(config.columns, (column) => ({
      name: column.name,
      type: column.getSQLType(),
      notNull: column.notNull,
      defaultValue: defaultOf(config.name)(column),
      primaryKey: column.primary
        ? 1
        : O.match(
            A.findFirstIndex(compositeKey, (name) => name === column.name),
            { onNone: () => 0, onSome: (place) => place + 1 }
          )
    })),
    foreignKeys: A.map(config.foreignKeys, (key) => {
      const reference = key.reference()
      return {
        columns: A.map(reference.columns, (column) => column.name),
        foreignTable: getTableConfig(reference.foreignTable).name,
        foreignColumns: A.map(reference.foreignColumns, (column) => column.name),
        ...R.getSomes({ onDelete: O.fromNullishOr(key.onDelete), onUpdate: O.fromNullishOr(key.onUpdate) })
      }
    }),
    indexes: A.map(config.indexes, (index) => ({
      name: index.config.name,
      unique: index.config.unique,
      parts: A.map(index.config.columns, (part) =>
        is(part, SqlChunk)
          ? partOf({ text: sqlOf(part), columns: names })
          : IndexPart.cases.Column.make({ name: part.name, descending: false })
      ),
      ...R.getSomes({ where: O.map(O.fromNullishOr(index.config.where), (where) => sqlText(sqlOf(where), names)) })
    })),
    uniques: A.appendAll(
      A.map(
        A.filter(config.columns, (column) => column.isUnique),
        (column) => ({ columns: [column.name] })
      ),
      A.map(config.uniqueConstraints, (unique) => ({ columns: A.map(unique.columns, (column) => column.name) }))
    ),
    checks: A.map(config.checks, (check) => ({ name: check.name, sql: sqlText(sqlOf(check.value), names) })),
    withoutRowid: false
  }
}

/**
 * The shape `table` declares, decoded, its lists in their fixed order: what `D1Test.storedShape` reads from a database
 * the migrations built, when the table file declares exactly what is stored.
 *
 * @category converting
 */
export const declaredShape = (table: SQLiteTable): Effect.Effect<StoredTable, S.SchemaError> =>
  Effect.map(S.decodeUnknownEffect(StoredTable)(declaredRead(table)), inOrder)
