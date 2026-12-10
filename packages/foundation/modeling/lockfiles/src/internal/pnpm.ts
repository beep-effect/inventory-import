/**
 * pnpm `pnpm-lock.yaml` (lockfileVersion 9+) parser normalizing importers, snapshots, peer declarations, link
 * resolution, and pnpm extension metadata into {@link LockfileFields}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import { LockfileImporter } from "../LockfileImporter.schema.ts"
import { PnpmCatalogs, PnpmExtension } from "../PnpmExtension.schema.ts"
import { ResolvedPackage } from "../ResolvedPackage.schema.ts"
import { splitPnpmStream } from "./documents.ts"
import { $I } from "./identity.ts"
import type { DependencyMap, ParseFailure, ResolvedEdges, WorkspaceEntry } from "./shared.ts"
import {
  LockfileFields,
  PackageResolution,
  extractWorkspaceDeps,
  framingFailure,
  gatePnpmVersion,
  importerDependencies,
  partitionEdges,
  peerDeclarations,
  slashPrefixes,
  splitNameVersion,
  splitPeerSuffix,
  toIntegrityHash,
  validationFailure,
  workspaceEntryOf
} from "./shared.ts"

const PnpmImporterDeps = S.optionalKey(
  S.Record(
    S.String,
    S.Struct({
      specifier: S.String.pipe(
        S.annotateKey({
          description: "Dependency specifier declared by the importer or catalog."
        })
      ),
      version: S.String.pipe(
        S.annotateKey({
          description: "Recorded package version or resolved dependency version."
        })
      )
    })
  )
).pipe(
  $I.annotate("PnpmImporterDeps", {
    description: "Optional pnpm importer dependency map containing declared specifiers and resolved versions."
  })
)

class PnpmImporter extends S.Opaque<PnpmImporter, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: PnpmImporterDeps.pipe(
      S.annotateKey({ description: "Declared runtime dependencies keyed by package name." })
    ),
    devDependencies: PnpmImporterDeps.pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    peerDependencies: PnpmImporterDeps.pipe(
      S.annotateKey({ description: "Declared peer dependencies keyed by package name." })
    ),
    optionalDependencies: PnpmImporterDeps.pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    ),
    publishDirectory: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Importer-relative `publishConfig.directory` that workspace links point at, so a link to it names its importer; the root importer owns no package row, so its links stay unresolved."
      })
    )
  }).pipe(
    $I.annotate("PnpmImporter", {
      description: "Permissive pnpm importer with declared dependency sections and optional published directory."
    })
  )
) {}

class PnpmLockfileRaw extends S.Opaque<PnpmLockfileRaw, { readonly brand: unique symbol }>()(
  S.Struct({
    lockfileVersion: S.Union([S.String, S.Finite]).pipe(
      S.annotateKey({
        description: "Recorded format version, preserved verbatim before gating or string conversion."
      })
    ),
    settings: PnpmExtension.fields.settings,
    overrides: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Dependency resolution overrides preserved as recorded." })
    ),
    catalogs: S.optionalKey(PnpmCatalogs).pipe(
      S.annotateKey({ description: "Named dependency catalogs preserved as recorded." })
    ),
    importers: S.Record(S.String, PnpmImporter).pipe(
      S.annotateKey({ description: "Workspace importer entries recorded by the lockfile." })
    ),
    packages: S.optionalKey(
      S.Record(
        S.String,
        S.Struct({
          resolution: S.optionalKey(PackageResolution).pipe(
            S.annotateKey({ description: "Optional package resolution metadata." })
          ),
          peerDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description: "Declared peer dependencies keyed by package name."
            })
          ),
          peerDependenciesMeta: S.optionalKey(
            S.Record(
              S.String,
              S.Struct({
                optional: S.optionalKey(S.Boolean).pipe(
                  S.annotateKey({
                    description: "Whether this peer dependency is optional."
                  })
                )
              })
            )
          ).pipe(
            S.annotateKey({
              description: "Optionality metadata keyed by peer dependency name."
            })
          ),
          dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description:
                "Declared runtime dependencies keyed by package name, recorded inline by a pre-v9 entry with no snapshot."
            })
          ),
          optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description: "Declared optional dependencies keyed by package name."
            })
          )
        })
      )
    ).pipe(S.annotateKey({ description: "Resolved package entries in lockfile traversal order." })),
    snapshots: S.optionalKey(
      S.Record(
        S.String,
        S.Struct({
          dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description: "Declared runtime dependencies keyed by package name."
            })
          ),
          optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
            S.annotateKey({
              description: "Declared optional dependencies keyed by package name."
            })
          )
        })
      )
    ).pipe(
      S.annotateKey({
        description: "Per-instance dependency sections keyed by pnpm snapshot identity, split out of packages in v9."
      })
    )
  }).pipe(
    $I.annotate("PnpmLockfileRaw", {
      description: "Supported pnpm document with importer entries, version metadata and per-instance snapshots."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(PnpmLockfileRaw)
}

type PnpmPackageEntry = NonNullable<PnpmLockfileRaw["packages"]>[string]

/**
 * Parse pnpm `pnpm-lock.yaml` content into the unified field bundle.
 *
 * **Details**
 *
 * `pnpm-lock.yaml` is a YAML stream of up to two documents: an optional env preamble followed by the main lockfile. An
 * empty main document after a preamble fails with `NoLockfileDocument` unless `configOnly` is `true`, in which case it
 * reads as an empty lockfile versioned by the preamble. Workspace packages are keyed by importer path with version
 * `"0.0.0"`.
 *
 * @category converting
 */
export const parsePnpm: {
  /**
   * Data-last: the `configOnly` flag first, for a pipe.
   *
   * **Example** (Parse a pnpm lockfile in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { parsePnpm } from "./pnpm.ts"
   *
   * Effect.runSync(pipe("lockfileVersion: 9\nimporters:\n  .: {}", parsePnpm(false))).lockfileVersion // => "9"
   * ```
   */
  (configOnly: boolean): (content: string) => Effect.Effect<LockfileFields, ParseFailure>
  /**
   * Data-first: the lockfile text and `configOnly` flag.
   *
   * **Example** (Parse a dependency-free pnpm workspace)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { parsePnpm } from "./pnpm.ts"
   *
   * Effect.runSync(parsePnpm("lockfileVersion: 9\nimporters:\n  .: {}", false)).lockfileVersion // => "9"
   * ```
   */
  (content: string, configOnly: boolean): Effect.Effect<LockfileFields, ParseFailure>
} = dual(
  2,
  Effect.fnUntraced(function* (content: string, configOnly: boolean): Effect.fn.Return<LockfileFields, ParseFailure> {
    const { preamble, main: document, documents } = yield* splitPnpmStream(content)
    if (P.isUndefined(document)) {
      if (P.isUndefined(preamble) || !configOnly) {
        return yield* Effect.fail(framingFailure("NoLockfileDocument", documents))
      }
      const lockfileVersion = yield* gatePnpmVersion(preamble)
      return LockfileFields.make({
        lockfileVersion,
        packages: [],
        workspaceDependencies: [],
        importers: [],
        extension: PnpmExtension.make({})
      })
    }
    yield* gatePnpmVersion(document)
    const validated = yield* PnpmLockfileRaw.decodeUnknownEffect(document).pipe(Effect.mapError(validationFailure))
    if (R.isEmptyRecord(validated.importers)) {
      return yield* Effect.fail(framingFailure("NoImporters", documents))
    }
    return yield* toFields(validated)
  })
)

const LINK_PREFIX = "link:"
const WORKSPACE_PREFIX = "workspace:"

const pushSegment =
  (segment: string) =>
  (segments: ReadonlyArray<string>): O.Option<ReadonlyArray<string>> => {
    if (Str.isEmpty(segment) || segment === ".") return O.some(segments)
    if (segment !== "..") return O.some(A.append(segments, segment))
    return A.isReadonlyArrayNonEmpty(segments) ? O.some(A.dropRight(segments, 1)) : O.none()
  }

/**
 * Normalize a `link:` target against the linking importer's path so a workspace edge can name the workspace importer's
 * instance id.
 *
 * **Details**
 *
 * A target that walks above the root or normalizes to empty (`link:.` from root) yields `Option.none()`.
 *
 * @category converting
 */
export const resolveLinkTarget: {
  /**
   * Data-first: the linking importer path and raw link target.
   *
   * **Example** (Resolve a root workspace link)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { resolveLinkTarget } from "./pnpm.ts"
   *
   * resolveLinkTarget("", "./packages/lib") // => O.some("packages/lib")
   * ```
   */
  (importerPath: string, target: string): O.Option<string>
  /**
   * Data-last: the raw link target first, for a pipe.
   *
   * **Example** (Resolve a workspace link in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { resolveLinkTarget } from "./pnpm.ts"
   *
   * pipe("", resolveLinkTarget("./packages/lib")) // => O.some("packages/lib")
   * ```
   */
  (target: string): (importerPath: string) => O.Option<string>
} = dual(2, (importerPath: string, target: string): O.Option<string> =>
  pipe(
    Str.split("/")(`${importerPath}/${target}`),
    A.reduce(O.some<ReadonlyArray<string>>([]), (segments, segment) => O.flatMap(segments, pushSegment(segment))),
    O.filter(A.isReadonlyArrayNonEmpty),
    O.map(A.join("/"))
  )
)

const owningImporter = (input: {
  readonly target: string
  readonly importerPaths: MutableHashSet.MutableHashSet<string>
}): O.Option<string> =>
  A.findFirst(A.reverse(slashPrefixes(input.target)), (candidate) => MutableHashSet.has(input.importerPaths, candidate))

const composedInstance = (input: {
  readonly name: string
  readonly version: string
  readonly instanceIds: PnpmIndex["instanceIds"]
}): O.Option<string> => {
  const bare = `${input.name}@${input.version}`
  if (MutableHashSet.has(input.instanceIds, bare)) return O.some(bare)
  return MutableHashSet.has(input.instanceIds, input.version) ? O.some(input.version) : O.none()
}

interface PnpmIndex {
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
  readonly importerPaths: MutableHashSet.MutableHashSet<string>
  readonly publishDirTargets: MutableHashMap.MutableHashMap<string, string>
}

const linkedInstance = (input: { readonly target: string; readonly index: PnpmIndex }): O.Option<string> =>
  MutableHashSet.has(input.index.instanceIds, input.target)
    ? O.some(input.target)
    : MutableHashMap.get(input.index.publishDirTargets, input.target)

/**
 * Resolve a normalized importer link using exact ids, declared publish directories, then workspace-specifier ownership
 * evidence.
 *
 * @category converting
 */
export const resolveImporterLink: {
  /**
   * Data-first: normalized link target, whether the specifier uses `workspace:`, and the workspace index.
   *
   * **Example** (Leave an unknown link unresolved)
   *
   * ```ts
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as MutableHashSet from "effect/MutableHashSet"
   * import * as O from "effect/Option"
   * import { resolveImporterLink } from "./pnpm.ts"
   *
   * O.isNone(
   *   resolveImporterLink("missing/dist", true, {
   *     instanceIds: MutableHashSet.empty<string>(),
   *     importerPaths: MutableHashSet.empty<string>(),
   *     publishDirTargets: MutableHashMap.empty<string, string>()
   *   })
   * ) // => true
   * ```
   */
  (target: string, workspace: boolean, index: PnpmIndex): O.Option<string>
  /**
   * Data-last: workspace flag and index first, for a pipe.
   *
   * **Example** (Resolve an unknown link in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as MutableHashSet from "effect/MutableHashSet"
   * import * as O from "effect/Option"
   * import { resolveImporterLink } from "./pnpm.ts"
   *
   * O.isNone(
   *   pipe(
   *     "missing/dist",
   *     resolveImporterLink(true, {
   *       instanceIds: MutableHashSet.empty<string>(),
   *       importerPaths: MutableHashSet.empty<string>(),
   *       publishDirTargets: MutableHashMap.empty<string, string>()
   *     })
   *   )
   * ) // => true
   * ```
   */
  (workspace: boolean, index: PnpmIndex): (target: string) => O.Option<string>
} = dual(3, (target: string, workspace: boolean, index: PnpmIndex): O.Option<string> =>
  O.orElse(linkedInstance({ target, index }), () =>
    workspace ? owningImporter({ target, importerPaths: index.importerPaths }) : O.none()
  )
)

const snapshotEdge = (input: {
  readonly name: string
  readonly version: string
  readonly index: PnpmIndex
}): O.Option<string> =>
  Str.startsWith(LINK_PREFIX)(input.version)
    ? O.flatMap(resolveLinkTarget("", Str.slice(LINK_PREFIX.length)(input.version)), (target) =>
        linkedInstance({ target, index: input.index })
      )
    : composedInstance({ name: input.name, version: input.version, instanceIds: input.index.instanceIds })

const importerEdge = (input: {
  readonly importerPath: string
  readonly name: string
  readonly info: { readonly specifier: string; readonly version: string }
  readonly index: PnpmIndex
}): O.Option<string> =>
  Str.startsWith(LINK_PREFIX)(input.info.version)
    ? O.flatMap(resolveLinkTarget(input.importerPath, Str.slice(LINK_PREFIX.length)(input.info.version)), (target) =>
        resolveImporterLink(target, Str.startsWith(WORKSPACE_PREFIX)(input.info.specifier), input.index)
      )
    : composedInstance({ name: input.name, version: input.info.version, instanceIds: input.index.instanceIds })

const importerDepGroups = (importer: PnpmImporter) =>
  [importer.dependencies, importer.devDependencies, importer.peerDependencies, importer.optionalDependencies] as const

const importerEdges = (input: {
  readonly importerPath: string
  readonly importer: PnpmImporter
  readonly index: PnpmIndex
}): ResolvedEdges.Encoded =>
  partitionEdges(
    A.flatMap(importerDepGroups(input.importer), (group) =>
      P.isUndefined(group)
        ? []
        : A.map(
            R.toEntries(group),
            ([name, info]) =>
              [name, importerEdge({ importerPath: input.importerPath, name, info, index: input.index })] as const
          )
    )
  )

const snapshotEdges = (input: {
  readonly sections: ReadonlyArray<DependencyMap | undefined>
  readonly index: PnpmIndex
}): ResolvedEdges.Encoded =>
  partitionEdges(
    A.flatMap(input.sections, (section) =>
      P.isUndefined(section)
        ? []
        : A.map(
            R.toEntries(section),
            ([name, version]) => [name, snapshotEdge({ name, version, index: input.index })] as const
          )
    )
  )

const toSpecifierMap = (
  deps: Readonly<Record<string, { readonly specifier: string; readonly version: string }>> | undefined
): DependencyMap | undefined =>
  P.isUndefined(deps)
    ? undefined
    : R.fromEntries(A.map(R.toEntries(deps), ([name, info]) => [name, info.specifier] as const))

const specifierSections = (importer: PnpmImporter): WorkspaceEntry.Encoded =>
  workspaceEntryOf({
    ...O.getSomesStruct({
      dependencies: O.fromUndefinedOr(toSpecifierMap(importer.dependencies)),
      devDependencies: O.fromUndefinedOr(toSpecifierMap(importer.devDependencies)),
      peerDependencies: O.fromUndefinedOr(toSpecifierMap(importer.peerDependencies)),
      optionalDependencies: O.fromUndefinedOr(toSpecifierMap(importer.optionalDependencies))
    })
  })

const isWorkspacePath = (path: string): boolean => path !== "." && Str.isNonEmpty(path)

const linkedWorkspaceNames = (importer: PnpmImporter): ReadonlyArray<string> =>
  A.flatMap(importerDepGroups(importer), (group) =>
    P.isUndefined(group)
      ? []
      : A.flatMap(R.toEntries(group), ([name, info]) =>
          Str.isNonEmpty(name) && Str.startsWith(LINK_PREFIX)(info.version) ? [name] : []
        )
  )

const withoutPeerSuffix = (key: string): string => splitPeerSuffix(key).plain

const isPnpmIdentity = (key: string): boolean => O.isSome(splitNameVersion(withoutPeerSuffix(key)))

const instanceKeys = (raw: PnpmLockfileRaw): ReadonlyArray<string> => {
  const snapshotKeys = P.isUndefined(raw.snapshots) ? [] : A.filter(R.keys(raw.snapshots), isPnpmIdentity)
  const covered = MutableHashSet.fromIterable(A.map(snapshotKeys, withoutPeerSuffix))
  const packageKeys = P.isUndefined(raw.packages)
    ? []
    : A.filter(R.keys(raw.packages), (key) => !MutableHashSet.has(covered, key) && isPnpmIdentity(key))
  return A.appendAll(snapshotKeys, packageKeys)
}

const publishDirTargetsOf = (raw: PnpmLockfileRaw): MutableHashMap.MutableHashMap<string, string> =>
  MutableHashMap.fromIterable(
    A.flatMap(R.toEntries(raw.importers), ([importerPath, importer]) =>
      isWorkspacePath(importerPath) && P.isNotUndefined(importer.publishDirectory)
        ? O.toArray(
            O.map(resolveLinkTarget(importerPath, importer.publishDirectory), (key) => [key, importerPath] as const)
          )
        : []
    )
  )

const emitPackage = (input: {
  readonly instanceId: string
  readonly meta: PnpmPackageEntry | undefined
  readonly sections: ReadonlyArray<DependencyMap | undefined>
  readonly index: PnpmIndex
}): Effect.Effect<ReadonlyArray<ResolvedPackage>, ParseFailure> =>
  O.match(splitNameVersion(withoutPeerSuffix(input.instanceId)), {
    onNone: () => Effect.succeed(A.empty()),
    onSome: ({ name, version }) => {
      const peers = peerDeclarations(input.meta?.peerDependencies, input.meta?.peerDependenciesMeta, undefined)
      const edges = snapshotEdges({ sections: input.sections, index: input.index })
      return Effect.map(toIntegrityHash(input.meta?.resolution?.integrity), (integrity) => [
        ResolvedPackage.make({
          name,
          version,
          instanceId: input.instanceId,
          ...O.getSomesStruct({ integrity }),
          isWorkspace: false,
          peerDependencies: peers.peerDependencies,
          peerDependenciesMeta: peers.peerDependenciesMeta,
          resolved: edges.resolved,
          unresolvedEdges: edges.unresolvedEdges
        })
      ])
    }
  })

const ownPackage = (input: { readonly raw: PnpmLockfileRaw; readonly key: string }): PnpmPackageEntry | undefined =>
  P.isNotUndefined(input.raw.packages) && R.has(input.raw.packages, input.key)
    ? input.raw.packages[input.key]
    : undefined

const instancePackages = Effect.fnUntraced(function* (input: {
  readonly raw: PnpmLockfileRaw
  readonly index: PnpmIndex
}): Effect.fn.Return<ReadonlyArray<ResolvedPackage>, ParseFailure> {
  const snapshotEntries = P.isUndefined(input.raw.snapshots) ? [] : R.toEntries(input.raw.snapshots)
  const snapshots = A.filter(snapshotEntries, ([key]) => isPnpmIdentity(key))
  const fromSnapshots = yield* Effect.forEach(
    snapshotEntries,
    ([key, snapshot]) =>
      emitPackage({
        instanceId: key,
        meta: ownPackage({ raw: input.raw, key: withoutPeerSuffix(key) }),
        sections: [snapshot.dependencies, snapshot.optionalDependencies],
        index: input.index
      }),
    { concurrency: 1 }
  )
  const covered = MutableHashSet.fromIterable(A.map(snapshots, ([key]) => withoutPeerSuffix(key)))
  const packageEntries = P.isUndefined(input.raw.packages) ? [] : R.toEntries(input.raw.packages)
  const orphans = yield* Effect.forEach(
    A.filter(packageEntries, ([key]) => !MutableHashSet.has(covered, key)),
    ([key, pkg]) =>
      emitPackage({
        instanceId: key,
        meta: pkg,
        sections: [pkg.dependencies, pkg.optionalDependencies],
        index: input.index
      }),
    { concurrency: 1 }
  )
  return A.appendAll(A.flatten(fromSnapshots), A.flatten(orphans))
})

const toFields = Effect.fn("PnpmLockfile.toFields")(function* (
  raw: PnpmLockfileRaw
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const namedImporters = A.filter(R.toEntries(raw.importers), ([path]) => Str.isNonEmpty(path))
  const workspaceRows = A.filter(namedImporters, ([path]) => isWorkspacePath(path))
  const importerPaths = MutableHashSet.fromIterable(A.map(workspaceRows, ([path]) => path))
  const index: PnpmIndex = {
    instanceIds: MutableHashSet.fromIterable(A.appendAll(A.fromIterable(importerPaths), instanceKeys(raw))),
    importerPaths,
    publishDirTargets: publishDirTargetsOf(raw)
  }
  const workspacePackages = A.map(workspaceRows, ([path, importer]) => {
    const edges = importerEdges({ importerPath: path, importer, index })
    return ResolvedPackage.make({
      name: path,
      version: "0.0.0",
      instanceId: path,
      isWorkspace: true,
      relativePath: path,
      resolved: edges.resolved,
      unresolvedEdges: edges.unresolvedEdges
    })
  })
  const resolvedInstances = yield* instancePackages({ raw, index })
  const packages = A.appendAll(workspacePackages, resolvedInstances)
  const workspaceNames = HashSet.fromIterable(
    A.appendAll(
      A.flatMap(namedImporters, ([, importer]) => linkedWorkspaceNames(importer)),
      A.map(workspaceRows, ([path]) => path)
    )
  )
  return LockfileFields.make({
    lockfileVersion: String(raw.lockfileVersion),
    packages,
    workspaceDependencies: extractWorkspaceDeps(
      MutableHashMap.fromIterable(
        A.map(namedImporters, ([path, importer]) => [path, specifierSections(importer)] as const)
      ),
      workspaceNames
    ),
    importers: A.map(namedImporters, ([path, importer]) =>
      LockfileImporter.make({
        path,
        dependencies: importerDependencies(importer, (info) => ({ specifier: info.specifier, version: info.version }))
      })
    ),
    extension: PnpmExtension.make(
      O.getSomesStruct({
        publishDirTargets: O.liftPredicate(
          R.fromEntries(index.publishDirTargets),
          (targets) => !R.isEmptyRecord(targets)
        ),
        catalogs: O.fromUndefinedOr(raw.catalogs),
        overrides: O.fromUndefinedOr(raw.overrides),
        settings: O.fromUndefinedOr(raw.settings)
      })
    )
  })
})
