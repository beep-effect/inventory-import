/**
 * The checks each catalog table derives from its stored row: one named check a column, its predicates the same the
 * read-only audit counts.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { catalogRows } from "./catalogRows.ts"

/**
 * Group the encoded predicates of a catalog table into the checks enforced on each of its columns.
 *
 * @category getters
 */
export const catalogChecks = ({
  table,
  columns
}: {
  readonly table: keyof typeof catalogRows
  readonly columns: R.ReadonlyRecord<string, AnySQLiteColumn>
}) => checksForRow({ table, row: catalogRows[table] })(columns)
