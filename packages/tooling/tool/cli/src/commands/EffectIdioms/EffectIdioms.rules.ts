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
import { TableProblem } from "./EffectIdioms.schema.ts"

/**
 * Every way the curated tables disagree with the installed modules, one case
 * each; empty when the tables place every installed module exactly once.
 *
 * **Details**
 *
 * A module is unplaced when neither the needs nor the exclusion table names
 * it, and doubled when both do. A needs or exclusion key that is not
 * installed is stale, and so is an overlay key the index does not list.
 *
 * `installed` — The extracted modules.
 *
 * `tables` — The curated tables to check.
 *
 * Returns one case per problem: unplaced, doubled, then stale entries.
 *
 *
 * @category getters
 */
export const effectModuleTableProblems: {
  /**
   * Data-last. Reporting an exclusion for an uninstalled module.
   *
   * **Example** (Reporting an exclusion for an uninstalled module)
   *
   * ```ts
   * import { effectModuleTableProblems } from "./EffectIdioms.rules.ts"
   * import { EffectInstalledModules, EffectModuleTables } from "./EffectIdioms.schema.ts"
   * import * as SemVer from "effect/SemVer"
   *
   * const installed = EffectInstalledModules.make({ effectVersion: SemVer.make({ major: 4, minor: 0, patch: 0 }), modules: [] })
   * const tables = EffectModuleTables.make({ needs: {}, exclusions: {}, overlay: {} })
   *
   * const stale = EffectModuleTables.make({ ...tables, exclusions: { "effect/Old": "Retired" } })
   * effectModuleTableProblems(stale)(installed).length // => 1
   * ```
   */
  (tables: EffectModuleTables): (installed: EffectInstalledModules) => ReadonlyArray<TableProblem>
  /**
   * Data-first. Matching empty tables to an empty installation.
   *
   * **Example** (Matching empty tables to an empty installation)
   *
   * ```ts
   * import { effectModuleTableProblems } from "./EffectIdioms.rules.ts"
   * import { EffectInstalledModules, EffectModuleTables } from "./EffectIdioms.schema.ts"
   * import * as SemVer from "effect/SemVer"
   *
   * const installed = EffectInstalledModules.make({ effectVersion: SemVer.make({ major: 4, minor: 0, patch: 0 }), modules: [] })
   * const tables = EffectModuleTables.make({ needs: {}, exclusions: {}, overlay: {} })
   *
   * effectModuleTableProblems(installed, tables) // => []
   * ```
   */
  (installed: EffectInstalledModules, tables: EffectModuleTables): ReadonlyArray<TableProblem>
} = dual(2, (installed: EffectInstalledModules, tables: EffectModuleTables): ReadonlyArray<TableProblem> => {
  const specifiers = HashSet.fromIterable(A.map(installed.modules, (module) => module.specifier))
  const isInstalled = (specifier: string): boolean => HashSet.has(specifiers, specifier)
  const listed = (specifier: string): boolean => R.has(tables.needs, specifier) && isInstalled(specifier)
  return [
    ...A.map(
      A.filter(
        installed.modules,
        (module) => !R.has(tables.needs, module.specifier) && !R.has(tables.exclusions, module.specifier)
      ),
      (module) => TableProblem.cases.Unplaced.make({ specifier: module.specifier })
    ),
    ...A.map(
      A.filter(R.keys(tables.needs), (specifier) => R.has(tables.exclusions, specifier)),
      (specifier) => TableProblem.cases.Doubled.make({ specifier })
    ),
    ...A.map(
      A.filter(A.appendAll(R.keys(tables.needs), R.keys(tables.exclusions)), (specifier) => !isInstalled(specifier)),
      (specifier) => TableProblem.cases.Stale.make({ specifier })
    ),
    ...A.map(
      A.filter(R.keys(tables.overlay), (specifier) => !listed(specifier)),
      (specifier) => TableProblem.cases.StaleOverlay.make({ specifier })
    )
  ]
})
