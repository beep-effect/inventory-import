/**
 * Read the CHECK predicates to count before rebuilding a table, without changing its declaration.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import type { SQL } from "drizzle-orm"
import type { AnySQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteDialect, check, getTableConfig } from "drizzle-orm/sqlite-core"

import { allOf, derived } from "./DrizzleCheck.rules.ts"

/**
 * A candidate CHECK on a named table. Its SQL comes exclusively from the repository's declarations.
 *
 * @category models
 */
export interface ViolationRule {
  readonly table: string
  readonly name: string
  readonly predicate: string
}

/**
 * The named predicates derived from each stored field, including all cases of a union row.
 *
 * @category getters
 */
export const encodedRules = (source: {
  readonly table: string
  readonly columns: ReadonlyArray<AnySQLiteColumn>
  readonly row: S.Top
}): ReadonlyArray<Result.Result<{ readonly name: string; readonly value: SQL }, string>> => {
  const ast = S.toEncoded(source.row).ast
  const cases = SchemaAST.isUnion(ast) ? ast.types : [ast]
  return A.map(source.columns, (column) => {
    const members = A.flatMap(cases, (member) =>
      SchemaAST.isObjects(member)
        ? A.map(
            A.filter(member.propertySignatures, (p) => p.name === column.name),
            (p) => S.make<S.Top>(p.type)
          )
        : []
    )
    if (members.length !== cases.length) return Result.fail(`Missing row schema for ${source.table}.${column.name}`)
    const sql = derived({ column, schema: S.Union(members) })
    if (O.isNone(sql)) return Result.fail(`Cannot derive the stored rule for ${source.table}.${column.name}`)
    return Result.succeed({ name: `${source.table}_${column.name}_encoded`, value: sql.value })
  })
}

/**
 * Include every union case when deriving a column's allowed values.
 *
 * @category converting
 */
export const rowRules = (source: {
  readonly table: SQLiteTable
  readonly row: S.Top
}): ReadonlyArray<Result.Result<ViolationRule, string>> => {
  const { name: table, columns, checks } = getTableConfig(source.table)
  const dialect = new SQLiteDialect()
  const encoded = encodedRules({ table, columns, row: source.row })
  // A table that declares its encoded checks holds each under the encoded rule's own name: counted once, as that rule.
  const encodedNames = A.map(A.getSuccesses(encoded), ({ name }) => name)
  return [
    ...A.map(
      encoded,
      Result.map(({ name, value }) => ({
        table,
        name,
        predicate: dialect.sqlToQuery(value).sql
      }))
    ),
    ...A.map(
      A.filter(checks, (check) => !A.contains(encodedNames, check.name)),
      (check) => Result.succeed({ table, name: check.name, predicate: dialect.sqlToQuery(check.value).sql })
    )
  ]
}

/**
 * Fold the audited predicates for a column into a single named constraint. Keep the
 * individual predicate names available to the read-only violations report.
 *
 * @category getters
 */
export const columnChecks = (predicates: ReadonlyArray<{ readonly name: string; readonly value: SQL }>) =>
  R.collect(
    A.groupBy(predicates, ({ name }) => Str.replace(name, /_[^_]+$/, "")),
    (_, group) => {
      const [first] = group
      return check(first.name, group.length === 1 ? first.value : allOf(A.map(group, (rule) => rule.value)))
    }
  )

/**
 * Turn a stored row's encoded rules into a table's column checks. Missing columns stop schema construction.
 *
 * @category constructors
 */
export const checksForRow =
  ({ table, row }: { readonly table: string; readonly row: S.Top }) =>
  (columns: R.ReadonlyRecord<string, AnySQLiteColumn>) =>
    columnChecks(A.map(encodedRules({ table, columns: R.values(columns), row }), Result.getOrThrow))
