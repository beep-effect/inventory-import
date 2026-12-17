/**
 * Access's row predicates and the structural rules agreed for Better Auth.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { getTableColumns } from "drizzle-orm"
import { SQLiteDialect } from "drizzle-orm/sqlite-core"

import { rowRules } from "@beep/d1/ViolationRules"

import { activity } from "./Activity.table.ts"
import { StoredActivity } from "./AuditTrailStore.adapter.ts"
import { authTables } from "./Auth.relations.ts"
import { authRules } from "./internal/authChecks.ts"

/**
 * Combines activity predicates from {@link rowRules} with the predicates {@link authRules} builds for each table
 * in {@link authTables}. Count each independently so an operator can identify the rule a row breaks.
 *
 * @category constructors
 */
export const accessViolationRules = () => {
  const dialect = new SQLiteDialect()
  return [
    ...rowRules({ table: activity, row: StoredActivity }),
    ...A.flatMap(R.toEntries(authTables), ([table, declaration]) =>
      A.map(
        authRules({ table, columns: getTableColumns(declaration) }),
        Result.map(({ name, value }) => ({
          table,
          name,
          predicate: dialect.sqlToQuery(value).sql
        }))
      )
    )
  ]
}
