/**
 * Pure integrity checking of a parsed lockfile against the workspace manifests it should describe.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { DependencyField } from "@beep/npm-spec/DependencySection"
import { Range } from "@beep/semver/Range"
import { SemVer } from "@beep/semver/SemVer"

import type { Lockfile } from "./Lockfile.ts"
import { $I } from "./internal/identity.ts"
import { DEP_TYPES, isWorkspaceSpecifier } from "./internal/shared.ts"

/**
 * The minimal manifest shape LockfileIntegrity.compare checks a lockfile against: a package name plus the four optional dependency maps.
 *
 * **Details**
 *
 * This package takes manifests as plain values so its consumers own manifest IO and may derive these from any richer
 * model.
 *
 * **Example** (Construct a manifest for comparison)
 *
 * ```ts
 * import { WorkspaceManifest } from "@beep/lockfiles/LockfileIntegrity"
 *
 * const manifest = WorkspaceManifest.make({ name: "@acme/app", dependencies: { effect: "^4.0.0" } })
 * manifest.dependencies?.effect // => "^4.0.0"
 * ```
 *
 * @see {@link WorkspaceManifest.Encoded} for fields such as `name` and `dependencies`
 * @see {@link LockfileIntegrity} for the result of comparing the manifests with the lockfile
 * @category models
 */
export class WorkspaceManifest extends S.Opaque<WorkspaceManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Workspace package identity used to match its manifest against lockfile workspace entries."
      })
    ),
    dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Runtime dependency specifiers declared by the workspace manifest."
      })
    ),
    devDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Development dependency specifiers declared by the workspace manifest."
      })
    ),
    peerDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Peer dependency specifiers declared by the workspace manifest."
      })
    ),
    optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Optional dependency specifiers declared by the workspace manifest."
      })
    )
  }).pipe(
    $I.annotate("WorkspaceManifest", {
      description:
        "The minimal manifest shape LockfileIntegrity.compare checks a lockfile against: a package name plus the four optional dependency maps."
    })
  )
) {
  /**
   * Decodes an encoded {@link WorkspaceManifest} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(WorkspaceManifest)

  /**
   * Encodes a {@link WorkspaceManifest} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(WorkspaceManifest)

  /**
   * Structural equivalence over two {@link WorkspaceManifest} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(WorkspaceManifest)

  /**
   * Guards whether an unknown value is a {@link WorkspaceManifest}.
   *
   * @category predicates
   */
  static readonly is = S.is(WorkspaceManifest)
}

export declare namespace WorkspaceManifest {
  /**
   * `WorkspaceManifest` as it is encoded.
   *
   * @see {@link WorkspaceManifest} for the schema that checks fields such as `name` and `dependencies`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly dependencies?: { readonly [x: string]: string }
    readonly devDependencies?: { readonly [x: string]: string }
    readonly peerDependencies?: { readonly [x: string]: string }
    readonly optionalDependencies?: { readonly [x: string]: string }
  }
}

interface UnsatisfiedConstraint {
  readonly workspace: string
  readonly dependency: string
  readonly constraint: string
  readonly resolved: string
  readonly depType: DependencyField
}

const allResolvedVersionsByName = (
  lockfile: Lockfile
): MutableHashMap.MutableHashMap<string, ReadonlyArray<string>> => {
  const index = MutableHashMap.empty<string, ReadonlyArray<string>>()
  for (const pkg of lockfile.packages) {
    const versions = MutableHashMap.get(index, pkg.name)
    MutableHashMap.set(index, pkg.name, O.isNone(versions) ? [pkg.version] : A.append(versions.value, pkg.version))
  }
  return index
}

const isUnsatisfied = (input: { readonly constraint: string; readonly candidates: ReadonlyArray<string> }): boolean => {
  const range = Result.getSuccess(Range.parseResult(input.constraint))
  const versions = A.getSomes(A.map(input.candidates, (candidate) => Result.getSuccess(SemVer.parseResult(candidate))))
  return (
    O.isSome(range) && A.isReadonlyArrayNonEmpty(versions) && !A.some(versions, (version) => range.value.test(version))
  )
}

const unsatisfiedRows = (input: {
  readonly manifest: WorkspaceManifest
  readonly resolvedIndex: MutableHashMap.MutableHashMap<string, ReadonlyArray<string>>
}): ReadonlyArray<UnsatisfiedConstraint> =>
  A.flatMap(DEP_TYPES, (depType) => {
    const section = input.manifest[depType]
    if (P.isUndefined(section)) return []
    return A.flatMap(R.toEntries(section), ([dependency, constraint]) =>
      isWorkspaceSpecifier(constraint)
        ? []
        : input.resolvedIndex.pipe(
            MutableHashMap.get(dependency),
            O.flatMap((candidates) =>
              isUnsatisfied({ constraint, candidates })
                ? O.some({
                    workspace: input.manifest.name,
                    dependency,
                    constraint,
                    resolved: A.join(candidates, ", "),
                    depType
                  })
                : O.none()
            ),
            O.toArray
          )
    )
  })

/**
 * Result of checking a parsed lockfile against the workspace's declared manifests.
 *
 * **Details**
 *
 * A data type, not an error: it reports what mismatches exist without failing anything.
 *
 * - `valid` — `true` when the lockfile is fully consistent.
 * - `missingWorkspaces` — workspace names present in the manifests but absent from the lockfile.
 * - `extraWorkspaces` — workspace names in the lockfile with no matching manifest.
 * - `unsatisfiedConstraints` — declared constraints the lockfile's resolved versions do not satisfy.
 *
 * **Example** (Inspect a consistent report)
 *
 * ```ts
 * import { LockfileIntegrity } from "@beep/lockfiles/LockfileIntegrity"
 *
 * const report = LockfileIntegrity.make({
 *   valid: true,
 *   missingWorkspaces: [],
 *   extraWorkspaces: [],
 *   unsatisfiedConstraints: []
 * })
 * report.valid // => true
 * ```
 *
 * @see {@link LockfileIntegrity.Encoded} for fields such as `valid` and `missingWorkspaces`
 * @see {@link WorkspaceManifest} for the declared dependencies used in the comparison
 * @category models
 */
export class LockfileIntegrity extends S.Opaque<LockfileIntegrity, { readonly brand: unique symbol }>()(
  S.Struct({
    valid: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether comparison found no missing workspaces, extra workspaces or unsatisfied constraints among the rows it checked."
      })
    ),
    missingWorkspaces: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Workspace package names declared by manifests but absent from the lockfile's workspace entries."
      })
    ),
    extraWorkspaces: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Workspace package names recorded in the lockfile without matching manifests."
      })
    ),
    unsatisfiedConstraints: S.Array(
      S.Struct({
        workspace: S.String.pipe(S.annotateKey({ description: "Workspace package declaring the constraint." })),
        dependency: S.String.pipe(S.annotateKey({ description: "Dependency package name." })),
        constraint: S.String.pipe(S.annotateKey({ description: "Declared SemVer range." })),
        resolved: S.String.pipe(S.annotateKey({ description: "Comma-separated resolved candidate versions." })),
        depType: DependencyField.pipe(S.annotateKey({ description: "Dependency section declaring the constraint." }))
      })
    ).pipe(
      S.annotateKey({
        description:
          "Declared SemVer constraints satisfied by no parseable resolved candidate, with workspace, dependency section and all candidate versions."
      })
    )
  }).pipe(
    $I.annotate("LockfileIntegrity", {
      description: "Result of checking a parsed lockfile against the workspace's declared manifests."
    })
  )
) {
  /**
   * Decodes an encoded {@link LockfileIntegrity} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(LockfileIntegrity)

  /**
   * Decodes an unknown value into a {@link LockfileIntegrity} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(LockfileIntegrity)

  /**
   * Encodes a {@link LockfileIntegrity} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LockfileIntegrity)

  /**
   * Structural equivalence over two {@link LockfileIntegrity} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LockfileIntegrity)

  /**
   * Guards whether an unknown value is a {@link LockfileIntegrity}.
   *
   * @category predicates
   */
  static readonly is = S.is(LockfileIntegrity)

  /**
   * Check a lockfile's consistency against workspace manifests — a total, pure function with no Effect, error channel,
   * or IO.
   *
   * **Details**
   *
   * Constraint checking is best-effort: `workspace:`, `link:`, and `file:` specifiers and rows whose range or every
   * resolved version does not parse as SemVer are skipped. A constraint is satisfied when any resolved version matches,
   * and an unsatisfied row reports every candidate in `resolved`. For pnpm, apply `Lockfile#withImporterNames` first so
   * workspace names align with manifest names.
   *
   * @category converting
   */
  static readonly compare: {
    /**
     * Data-first: the parsed lockfile and workspace manifests.
     *
     * **Example** (Report a missing workspace)
     *
     * ```ts
     * import { Lockfile } from "@beep/lockfiles/Lockfile"
     * import { LockfileIntegrity, WorkspaceManifest } from "@beep/lockfiles/LockfileIntegrity"
     *
     * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
     * const report = LockfileIntegrity.compare(lockfile, [WorkspaceManifest.make({ name: "@acme/app" })])
     * report.missingWorkspaces // => ["@acme/app"]
     * ```
     */
    (lockfile: Lockfile, manifests: ReadonlyArray<WorkspaceManifest>): LockfileIntegrity
    /**
     * Data-last: workspace manifests first, for a pipe.
     *
     * **Example** (Compare in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Lockfile } from "@beep/lockfiles/Lockfile"
     * import { LockfileIntegrity, WorkspaceManifest } from "@beep/lockfiles/LockfileIntegrity"
     *
     * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
     * const report = pipe(lockfile, LockfileIntegrity.compare([WorkspaceManifest.make({ name: "@acme/app" })]))
     * report.missingWorkspaces // => ["@acme/app"]
     * ```
     */
    (manifests: ReadonlyArray<WorkspaceManifest>): (lockfile: Lockfile) => LockfileIntegrity
  } = dual(2, (lockfile: Lockfile, manifests: ReadonlyArray<WorkspaceManifest>): LockfileIntegrity => {
    const lockfileWsNames = MutableHashSet.fromIterable(
      A.flatMap(lockfile.packages, (pkg) => (pkg.isWorkspace && P.isNotUndefined(pkg.relativePath) ? [pkg.name] : []))
    )
    const manifestNames = MutableHashSet.fromIterable(A.map(manifests, (manifest) => manifest.name))
    const missingWorkspaces = manifestNames.pipe(
      A.fromIterable,
      A.filter((name) => !MutableHashSet.has(lockfileWsNames, name))
    )
    const extraWorkspaces = lockfileWsNames.pipe(
      A.fromIterable,
      A.filter((name) => !MutableHashSet.has(manifestNames, name))
    )
    const resolvedIndex = allResolvedVersionsByName(lockfile)
    const unsatisfiedConstraints = A.flatMap(manifests, (manifest) => unsatisfiedRows({ manifest, resolvedIndex }))
    return LockfileIntegrity.make({
      valid:
        A.isReadonlyArrayEmpty(missingWorkspaces) &&
        A.isReadonlyArrayEmpty(extraWorkspaces) &&
        A.isReadonlyArrayEmpty(unsatisfiedConstraints),
      missingWorkspaces,
      extraWorkspaces,
      unsatisfiedConstraints
    })
  })
}

export declare namespace LockfileIntegrity {
  /**
   * `LockfileIntegrity` as it is encoded.
   *
   * @see {@link LockfileIntegrity} for the schema that checks fields such as `valid` and `missingWorkspaces`
   * @category models
   */
  export interface Encoded {
    readonly valid: boolean
    readonly missingWorkspaces: ReadonlyArray<string>
    readonly extraWorkspaces: ReadonlyArray<string>
    readonly unsatisfiedConstraints: ReadonlyArray<{
      readonly workspace: string
      readonly dependency: string
      readonly constraint: string
      readonly resolved: string
      readonly depType: DependencyField.Encoded
    }>
  }
}
