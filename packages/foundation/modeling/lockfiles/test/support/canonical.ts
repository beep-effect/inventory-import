/**
 * Shared test helpers for canonicalizing generated lockfile models and constructing format-tagged lockfiles.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Result from "effect/Result"

import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
import { Lockfile } from "@beep/lockfiles/Lockfile"
import type { LockfileFormat } from "@beep/lockfiles/LockfileFormat"
import { LockfileImporter } from "@beep/lockfiles/LockfileImporter"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import * as O from "@beep/utils/Option"

import { LockfileFields } from "../../src/internal/shared.ts"

/**
 * Reclassify an {@link ImporterDependency}'s specifier from its raw text so derived arbitraries stay internally
 * consistent.
 *
 * @category converting
 */
export const withSpecifierReclassified = (dependency: ImporterDependency): ImporterDependency =>
  ImporterDependency.make({
    name: dependency.name,
    specifier: Result.getOrThrowWith(
      DependencySpecifier.FromString.decodeResult(dependency.specifier.raw).pipe(
        Result.orElse(() => DependencySpecifier.FromString.decodeResult("^1.0.0"))
      ),
      (error) => error
    ),
    ...O.getSomesStruct({
      version: O.fromUndefinedOr(dependency.version),
      peerSuffix: O.fromUndefinedOr(dependency.peerSuffix)
    }),
    depType: dependency.depType
  })

/**
 * Reclassify every dependency specifier carried by a {@link LockfileImporter}.
 *
 * @category converting
 */
export const canonicalImporter = (importer: LockfileImporter): LockfileImporter =>
  LockfileImporter.make({
    path: importer.path,
    dependencies: A.map(importer.dependencies, withSpecifierReclassified)
  })

const toCanonicalFields = (value: {
  readonly lockfileVersion: Lockfile["lockfileVersion"]
  readonly packages: Lockfile["packages"]
  readonly workspaceDependencies: Lockfile["workspaceDependencies"]
  readonly importers: Lockfile["importers"]
  readonly extension?: Lockfile["extension"]
}) => ({
  lockfileVersion: value.lockfileVersion,
  packages: value.packages,
  workspaceDependencies: value.workspaceDependencies,
  importers: A.map(value.importers, canonicalImporter),
  ...O.getSomesStruct({
    extension: O.fromUndefinedOr(value.extension)
  })
})

/**
 * Reclassify every importer dependency specifier carried by a {@link Lockfile}.
 *
 * @category converting
 */
export const canonicalLockfile = (value: Lockfile): Lockfile =>
  Lockfile.make({ format: value.format, ...toCanonicalFields(value) })

/**
 * Reclassify every importer dependency specifier carried by a {@link LockfileFields} bundle.
 *
 * @category converting
 */
export const canonicalLockfileFields = (value: LockfileFields): LockfileFields =>
  LockfileFields.make(toCanonicalFields(value))

/**
 * Build a {@link Lockfile} for a given format from a normalized {@link LockfileFields} bundle.
 *
 * @category constructors
 */
export const makeTestLockfile = (input: {
  readonly format: LockfileFormat
  readonly fields: LockfileFields
}): Lockfile =>
  Lockfile.make({
    format: input.format,
    lockfileVersion: input.fields.lockfileVersion,
    packages: input.fields.packages,
    workspaceDependencies: input.fields.workspaceDependencies,
    importers: input.fields.importers,
    ...O.getSomesStruct({ extension: O.fromUndefinedOr(input.fields.extension) })
  })
