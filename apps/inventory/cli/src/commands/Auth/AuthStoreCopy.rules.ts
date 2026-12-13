/**
 * The pure half of moving a stage's authentication tables from D1 to PostgreSQL: which columns travel, what each
 * stored value becomes on the other side, and what a readback of either store holds and how two readbacks differ.
 *
 * **Details**
 *
 * The rule not to break: no value is dropped or changed without a word. A D1 column PostgreSQL has no column for
 * refuses the copy unless the schema names it as kept in D1 with its reason; a value that does not read as its
 * PostgreSQL type refuses the copy with the table, the column and the row's id, never the value itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import type { PostgresKind } from "./AuthStoreCopy.schema.ts"
import type { PostgresColumn, TableReadback } from "./AuthStoreCopy.schema.ts"
import { AuthStoreTable } from "./AuthStoreCopy.schema.ts"

/**
 * One stored row, column name to value, as a driver answers it.
 *
 * @category models
 */
export type StoredRow = Readonly<Record<string, unknown>>

const readJson = UnknownValue.FromJson.decodeUnknownOption

const writeJson = UnknownValue.FromJson.encodeUnknownOption

const asRecord = S.decodeUnknownOption(S.Record(S.String, S.Unknown))

/** JSON with every object's keys sorted, so two equal values print alike whichever store held them. */
const canonicalJson = (value: unknown): string => {
  if (A.isArray(value)) return `[${A.join(A.map(value, canonicalJson), ",")}]`
  const record = P.isObject(value) ? asRecord(value) : O.none()
  if (O.isSome(record)) {
    const entries = A.sort(
      R.toEntries(record.value),
      Order.mapInput(Order.String, ([key]: readonly [string, unknown]) => key)
    )
    return `{${A.join(
      A.map(entries, ([key, inner]) => `${O.getOrElse(writeJson(key), () => "")}:${canonicalJson(inner)}`),
      ","
    )}}`
  }
  return O.getOrElse(writeJson(value), () => "unwritable")
}

/**
 * The PostgreSQL columns a table's rows are copied into and compared across: those D1 also holds and not kept in
 * D1 on purpose. Refuses a D1 column PostgreSQL has no column for, unless it is kept in D1 on purpose, and a
 * PostgreSQL column a row must give that D1 does not hold (or that stays kept in D1).
 *
 * @category getters
 */
export const copyColumns = (input: {
  readonly table: AuthStoreTable
  readonly d1: ReadonlyArray<string>
  readonly postgres: ReadonlyArray<PostgresColumn>
}): Result.Result<ReadonlyArray<PostgresColumn>, string> => {
  const kept = O.getOrElse(O.fromUndefinedOr(AuthStoreTable.keptInD1[input.table]), () => ({}))
  const inPostgres = (name: string) => A.some(input.postgres, (column) => column.name === name)
  const dropped = A.filter(input.d1, (name) => !inPostgres(name) && !R.has(kept, name))
  if (A.isReadonlyArrayNonEmpty(dropped))
    return Result.fail(
      `${input.table}: D1 holds ${A.join(dropped, ", ")} and PostgreSQL has no column for it. Nothing was copied.`
    )
  const unmet = A.filter(
    input.postgres,
    (column) => column.required && (!A.contains(input.d1, column.name) || R.has(kept, column.name))
  )
  if (A.isReadonlyArrayNonEmpty(unmet))
    return Result.fail(
      `${input.table}: PostgreSQL requires ${A.join(
        A.map(unmet, (column) => column.name),
        ", "
      )} and D1 holds no such column. Nothing was copied.`
    )
  return Result.succeed(
    A.filter(input.postgres, (column) => A.contains(input.d1, column.name) && !R.has(kept, column.name))
  )
}

const asBoolean = (value: unknown): O.Option<boolean> =>
  value === 1 || value === true ? O.some(true) : value === 0 || value === false ? O.some(false) : O.none()

const asInstant = (value: unknown): O.Option<DateTime.Utc> =>
  P.isString(value) || P.isDate(value) ? O.map(DateTime.make(value), DateTime.toUtc) : O.none()

const asInteger = (value: unknown): O.Option<unknown> =>
  P.isNumber(value) && Number.isInteger(value) ? O.some(value) : O.none()

/** How a present D1 value reads as each PostgreSQL kind, or none when it does not. */
const readAs: Readonly<Record<PostgresKind, (value: unknown) => O.Option<unknown>>> = {
  text: (value) => (P.isString(value) ? O.some(value) : O.none()),
  bool: asBoolean,
  int4: asInteger,
  int8: asInteger,
  jsonb: (value) => (P.isString(value) ? O.flatMap(readJson(value), writeJson) : writeJson(value)),
  timestamp: (value) => O.map(asInstant(value), DateTime.formatIso)
}

/** What one D1 value becomes for PostgreSQL's column of this kind, or none when it does not read as that kind. */
const postgresValueOf = ({
  kind,
  value
}: {
  readonly kind: PostgresKind
  readonly value: unknown
}): O.Option<unknown> => (P.isNullish(value) ? O.some(null) : readAs[kind](value))

/**
 * A D1 row as PostgreSQL's `jsonb_array_elements` copy takes it, column by column. Refuses with the table, the column
 * and the row's id when a value does not read as its column's type; the value itself is never named.
 *
 * @category getters
 */
export const postgresRow = (input: {
  readonly table: AuthStoreTable
  readonly columns: ReadonlyArray<PostgresColumn>
  readonly row: StoredRow
}): Result.Result<Record<string, unknown>, string> =>
  Result.all(
    R.fromEntries(
      A.map(input.columns, (column) => [
        column.name,
        Result.fromOption(
          postgresValueOf({ kind: column.kind, value: input.row[column.name] }),
          () =>
            `${input.table}.${column.name} of row ${String(input.row["id"])} does not read as ${column.kind}. Nothing was copied.`
        )
      ])
    )
  )

const unreadable = () => "unreadable"

/** How a present value of each PostgreSQL kind prints, so the same stored meaning prints alike in either store. */
const printAs: Readonly<Record<PostgresKind, (value: unknown) => string>> = {
  text: canonicalJson,
  bool: (value) => O.match(asBoolean(value), { onNone: unreadable, onSome: String }),
  int4: String,
  int8: String,
  jsonb: (value) =>
    P.isString(value)
      ? O.match(readJson(value), { onNone: unreadable, onSome: (parsed) => `json:${canonicalJson(parsed)}` })
      : unreadable(),
  timestamp: (value) => O.match(asInstant(value), { onNone: unreadable, onSome: DateTime.formatIso })
}

/** One value, normalised so the same stored meaning prints alike in either store. */
const normalised = ({ kind, value }: { readonly kind: PostgresKind; readonly value: unknown }): string =>
  P.isNullish(value) ? "sql:null" : printAs[kind](value)

/** One identifier as text: a string as it is, a number by its digits, any other value as its canonical JSON. */
const identifierText = (value: unknown): string =>
  P.isNullish(value) ? "-" : P.isString(value) ? value : P.isNumber(value) ? String(value) : canonicalJson(value)

/** The identifiers of one row: its id and the ids it points at, a missing one as "-". */
const identityOf = ({ table, row }: { readonly table: AuthStoreTable; readonly row: StoredRow }) =>
  A.join(
    A.map(AuthStoreTable.identity[table], (column) => identifierText(row[column])),
    " "
  )

/**
 * What a store holds of one table, before its digests: each row's identifiers and each row's shared values,
 * normalised, both sorted. The columns are the ones both stores hold, so the two stores' lines can be compared.
 *
 * @category getters
 */
export const readbackParts = (input: {
  readonly table: AuthStoreTable
  readonly columns: ReadonlyArray<PostgresColumn>
  readonly rows: ReadonlyArray<StoredRow>
}): { readonly ids: ReadonlyArray<string>; readonly content: ReadonlyArray<string> } => ({
  ids: A.sort(
    A.map(input.rows, (row) => identityOf({ table: input.table, row })),
    Order.String
  ),
  content: A.sort(
    A.map(input.rows, (row) =>
      A.join(
        A.map(
          input.columns,
          (column) => `${column.name}=${normalised({ kind: column.kind, value: row[column.name] })}`
        ),
        "\u0000"
      )
    ),
    Order.String
  )
})

/**
 * Every way PostgreSQL's readback differs from D1's, one sentence a table, in copy order; empty when the two hold the
 * same rows with the same identifiers and, but for a transient table, the same values.
 *
 * @category getters
 */
export const readbackDifferences = (input: {
  readonly d1: ReadonlyArray<TableReadback>
  readonly postgres: ReadonlyArray<TableReadback>
}): ReadonlyArray<string> =>
  A.flatMap(AuthStoreTable.inCopyOrder, (table): ReadonlyArray<string> => {
    const d1 = A.findFirst(input.d1, (read) => read.table === table)
    const postgres = A.findFirst(input.postgres, (read) => read.table === table)
    if (O.isNone(d1) || O.isNone(postgres)) return [`${table}: one of the two stores was not read.`]
    const [before, after] = [d1.value, postgres.value]
    if (before.count !== after.count) return [`${table}: D1 holds ${before.count} rows, PostgreSQL ${after.count}.`]
    if (before.identities !== after.identities) {
      const onlyD1 = A.difference(before.ids, after.ids).length
      const onlyPostgres = A.difference(after.ids, before.ids).length
      return [`${table}: the identifiers differ, ${onlyD1} only in D1 and ${onlyPostgres} only in PostgreSQL.`]
    }
    if (before.content !== after.content && !A.contains(AuthStoreTable.transient, table))
      return [`${table}: the same rows hold different values.`]
    return []
  })

/**
 * The lines a readback prints for one store: per table its count and the two digests, then every row's identifiers.
 *
 * @category getters
 */
export const readbackLines = (input: {
  readonly store: string
  readonly tables: ReadonlyArray<TableReadback>
}): ReadonlyArray<string> =>
  A.flatMap(input.tables, (read) => [
    `${input.store} ${read.table} rows=${read.count} identities=${Str.takeLeft(read.identities, 16)} content=${Str.takeLeft(read.content, 16)}`,
    ...A.map(read.ids, (ids) => `${input.store} ${read.table} id ${ids}`)
  ])
