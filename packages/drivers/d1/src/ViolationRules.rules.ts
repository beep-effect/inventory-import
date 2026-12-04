/**
 * Read the CHECK predicates to count before rebuilding a table, without changing its declaration.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import type { SQLiteTable } from "drizzle-orm/sqlite-core"
import { SQLiteDialect, getTableConfig } from "drizzle-orm/sqlite-core"

import { derived } from "./DrizzleCheck.rules.ts"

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
 * Include every union case when deriving a column's allowed values.
 *
 * @category converting
 */
export const rowRules = (source: {
  readonly table: SQLiteTable
  readonly row: S.Top
}): ReadonlyArray<Result.Result<ViolationRule, string>> => {
  const { name: table, columns, checks } = getTableConfig(source.table)
  const ast = S.toEncoded(source.row).ast
  const cases = SchemaAST.isUnion(ast) ? ast.types : [ast]
  const dialect = new SQLiteDialect()
  return [
    ...A.map(columns, (column) => {
      const members = A.flatMap(cases, (member) =>
        SchemaAST.isObjects(member)
          ? A.map(
              A.filter(member.propertySignatures, (p) => p.name === column.name),
              (p) => S.make<S.Top>(p.type)
            )
          : []
      )
      if (members.length !== cases.length) return Result.fail(`Missing row schema for ${table}.${column.name}`)
      const sql = derived({ column, schema: S.Union(members) })
      if (O.isNone(sql)) return Result.fail(`Cannot derive the stored rule for ${table}.${column.name}`)
      return Result.succeed({
        table,
        name: `${table}_${column.name}_encoded`,
        predicate: dialect.sqlToQuery(sql.value).sql
      })
    }),
    ...A.map(checks, (check) =>
      Result.succeed({ table, name: check.name, predicate: dialect.sqlToQuery(check.value).sql })
    )
  ]
}
