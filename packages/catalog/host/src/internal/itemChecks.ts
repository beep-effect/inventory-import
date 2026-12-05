/**
 * The checks each table of the items family derives from its stored row: one named check a column, its predicates
 * the same the read-only audit counts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { columnChecks, encodedRules } from "@beep/d1/ViolationRules"

import { itemFamilyRows } from "./itemStorageRows.ts"

/**
 * Group the encoded predicates of an items-family table into the checks enforced on each of its columns.
 *
 * @category getters
 */
export const itemChecks = ({
  table,
  columns
}: {
  readonly table: keyof typeof itemFamilyRows
  readonly columns: Readonly<Record<string, AnySQLiteColumn>>
}) =>
  columnChecks(
    A.map(encodedRules({ table, columns: R.values(columns), row: itemFamilyRows[table] }), Result.getOrThrow)
  )
