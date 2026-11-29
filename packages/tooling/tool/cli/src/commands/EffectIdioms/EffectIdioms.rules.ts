/**
 * Compare the installed Effect modules with the curated placement and overlay tables.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"

import type { EffectInstalledModules, EffectModuleTables } from "./EffectIdioms.schema.ts"

/**
 * Every way the curated tables disagree with the installed modules, one line
 * each; empty when the tables place every installed module exactly once.
 *
 * **Details**
 *
 * A module is unplaced when neither the needs nor the exclusion table names
 * it, and doubled when both do. A needs or exclusion key that is not
 * installed is stale, and so is an overlay key the index does not list.
 *
 * @param installed - The extracted modules.
 * @param tables - The curated tables to check.
 * @returns One line per problem: unplaced, doubled, then stale entries.
 * @category validation
 */
export const effectModuleTableProblems: {
  (tables: EffectModuleTables): (installed: EffectInstalledModules) => ReadonlyArray<string>
  (installed: EffectInstalledModules, tables: EffectModuleTables): ReadonlyArray<string>
} = dual(2, (installed: EffectInstalledModules, tables: EffectModuleTables): ReadonlyArray<string> => {
  const specifiers = HashSet.fromIterable(A.map(installed.modules, (module) => module.specifier))
  const isInstalled = (specifier: string): boolean => HashSet.has(specifiers, specifier)
  const listed = (specifier: string): boolean => R.has(tables.needs, specifier) && isInstalled(specifier)
  return [
    ...A.map(
      A.filter(
        installed.modules,
        (module) => !R.has(tables.needs, module.specifier) && !R.has(tables.exclusions, module.specifier)
      ),
      (module) => `unplaced: ${module.specifier} is in neither the needs nor the exclusion table`
    ),
    ...A.map(
      A.filter(R.keys(tables.needs), (specifier) => R.has(tables.exclusions, specifier)),
      (specifier) => `doubled: ${specifier} is in both the needs and the exclusion table`
    ),
    ...A.map(
      A.filter(A.appendAll(R.keys(tables.needs), R.keys(tables.exclusions)), (specifier) => !isInstalled(specifier)),
      (specifier) => `stale: ${specifier} is not installed`
    ),
    ...A.map(
      A.filter(R.keys(tables.overlay), (specifier) => !listed(specifier)),
      (specifier) => `stale overlay: ${specifier} is not a listed module`
    )
  ]
})
