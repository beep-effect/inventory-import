/**
 * The catalog predicates available to the read-only database audit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"

import { rowRules } from "@beep/d1/ViolationRules"

import { catalogRows } from "./internal/catalogRows.ts"
import { catalogTables } from "./internal/catalogTables.ts"

/**
 * Collect the schema-derived and declared predicates for every stored catalog row.
 *
 * @category getters
 */
export const catalogViolationRules = () =>
  A.flatMap(R.keys(catalogRows), (name) => rowRules({ table: catalogTables[name], row: catalogRows[name] }))
