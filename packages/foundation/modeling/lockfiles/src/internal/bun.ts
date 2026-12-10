/**
 * Bun `bun.lock` (JSONC) parser normalizing workspaces, package tuples, outgoing edges, and bun extension metadata
 * into {@link LockfileFields}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Jsonc } from "@beep/jsonc/Jsonc"
import * as O from "@beep/utils/Option"

import { BunExtension } from "../BunExtension.schema.ts"
import { LockfileImporter } from "../LockfileImporter.schema.ts"
import { ResolvedPackage } from "../ResolvedPackage.schema.ts"
import { $I } from "./identity.ts"
import type { DependencyMap, ParseFailure } from "./shared.ts"
import {
  LockfileFields,
  extractWorkspaceDeps,
  importerDependencies,
  installNameOf,
  peerDeclarations,
  resolveByCandidates,
  sectionNames,
  slashPrefixes,
  splitNameVersion,
  syntaxFailure,
  toIntegrityHash,
  validationFailure,
  workspaceEntryOf
} from "./shared.ts"

const BunDepRecord = S.optionalKey(S.Record(S.String, S.String)).pipe(
  $I.annotate("BunDepRecord", { description: "Optional dependency names and their declared specifier strings." })
)

const BunOptionalPeers = S.String.pipe(
  S.Array,
  S.optionalKey,
  $I.annotate("BunOptionalPeers", {
    description:
      "Optional peer dependency names bun records as an array, not a meta object, in workspace entries and package tuples."
  })
)

class BunWorkspaceEntry extends S.Opaque<BunWorkspaceEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded package or workspace name." })),
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Recorded package version or resolved dependency version."
      })
    ),
    dependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared runtime dependencies keyed by package name."
      })
    ),
    devDependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    peerDependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared peer dependencies keyed by package name."
      })
    ),
    optionalDependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    ),
    optionalPeers: BunOptionalPeers.pipe(S.annotateKey({ description: "Peer dependency names bun marks optional." }))
  }).pipe(
    $I.annotate("BunWorkspaceEntry", {
      description: "Permissive bun workspace manifest entry with declared dependencies and optional peer names."
    })
  )
) {}

class BunPackageInfo extends S.Opaque<BunPackageInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: BunDepRecord.pipe(
      S.annotateKey({ description: "Declared runtime dependencies keyed by package name." })
    ),
    devDependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    optionalDependencies: BunDepRecord.pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    ),
    peerDependencies: BunDepRecord.pipe(
      S.annotateKey({ description: "Declared peer dependencies keyed by package name." })
    ),
    optionalPeers: BunOptionalPeers.pipe(S.annotateKey({ description: "Peer dependency names bun marks optional." }))
  }).pipe(
    $I.annotate("BunPackageInfo", {
      description: "Optional tuple metadata decoded independently so malformed metadata does not discard its package."
    })
  )
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(BunPackageInfo)
}

const readBunPackageInfo = (value: unknown): O.Option<BunPackageInfo> =>
  Result.getSuccess(BunPackageInfo.decodeUnknownResult(value))

class BunLockfileRaw extends S.Opaque<BunLockfileRaw, { readonly brand: unique symbol }>()(
  S.Struct({
    lockfileVersion: S.Finite.pipe(
      S.annotateKey({
        description: "Recorded format version, preserved verbatim before gating or string conversion."
      })
    ),
    workspaces: S.optionalKey(S.Record(S.String, BunWorkspaceEntry)).pipe(
      S.annotateKey({ description: "Workspace entries keyed by their recorded directory." })
    ),
    packages: S.optionalKey(S.Record(S.String, S.Array(S.Unknown))).pipe(
      S.annotateKey({ description: "Resolved package entries in lockfile traversal order." })
    ),
    catalog: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({ description: "Default bun dependency catalog preserved as recorded." })
    ),
    catalogs: S.optionalKey(S.Record(S.String, S.Record(S.String, S.Unknown))).pipe(
      S.annotateKey({ description: "Named dependency catalogs preserved as recorded." })
    ),
    overrides: BunExtension.fields.overrides,
    trustedDependencies: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Dependency names bun trusts to run install scripts."
      })
    )
  }).pipe(
    $I.annotate("BunLockfileRaw", {
      description: "Permissive bun JSONC lockfile with workspace entries, package tuples and extension fields."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(BunLockfileRaw)
}

/**
 * Parse bun `bun.lock` (JSONC) content into the unified field bundle.
 *
 * **Details**
 *
 * Resolved packages are tuples whose first element is `"name@version"`; the integrity hash is read at tuple index 3.
 *
 * **Example** (Parse an empty text bun lockfile)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { parseBun } from "./bun.ts"
 *
 * Effect.runSync(parseBun('{"lockfileVersion":1,"workspaces":{},"packages":{}}')).packages.length // => 0
 * ```
 *
 * @category converting
 */
export const parseBun = Effect.fn("BunLockfile.parse")(function* (
  content: string
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const parsed = yield* Jsonc.parse(content).pipe(Effect.mapError(syntaxFailure))
  const validated = yield* BunLockfileRaw.decodeUnknownEffect(parsed).pipe(Effect.mapError(validationFailure))
  return yield* toFields(validated)
})

const LONGEST_FIRST = Order.mapInput(Order.flip(Order.Number), (prefix: string) => prefix.length)

const nestedKey = (prefix: string, name: string): string => (Str.isEmpty(prefix) ? name : `${prefix}/${name}`)

const resolveBunEdges = (input: {
  readonly key: string
  readonly sections: ReadonlyArray<DependencyMap | undefined>
  readonly positionKeys: MutableHashSet.MutableHashSet<string>
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
}): Record<string, string> => {
  const names = sectionNames(input.sections)
  if (MutableHashSet.size(names) === 0) return {}
  const ancestors = A.filter(slashPrefixes(input.key), (prefix) => MutableHashSet.has(input.positionKeys, prefix))
  const prefixes = A.append(A.sort(A.prepend(ancestors, input.key), LONGEST_FIRST), "")
  return resolveByCandidates(names, prefixes, nestedKey, input.instanceIds)
}

const infoSections = (info: O.Option<BunPackageInfo>): ReadonlyArray<DependencyMap | undefined> =>
  O.match(info, {
    onNone: A.empty,
    onSome: (value) => [value.dependencies, value.devDependencies, value.optionalDependencies, value.peerDependencies]
  })

const workspaceSections = (entry: BunWorkspaceEntry): ReadonlyArray<DependencyMap | undefined> => [
  entry.dependencies,
  entry.devDependencies,
  entry.optionalDependencies,
  entry.peerDependencies
]

interface BunWorkspaceRow {
  readonly path: string
  readonly entry: BunWorkspaceEntry
  readonly name: string
}

interface BunPackageRow {
  readonly key: string
  readonly tuple: ReadonlyArray<unknown>
  readonly name: string
  readonly installName: string
  readonly version: string
}

const workspaceNameOf = (input: { readonly path: string; readonly name: string | undefined }): string =>
  P.isUndefined(input.name) || Str.isEmpty(input.name) ? input.path : input.name

const workspaceRows = (raw: BunLockfileRaw): ReadonlyArray<BunWorkspaceRow> => {
  if (P.isUndefined(raw.workspaces)) return []
  return A.flatMap(R.toEntries(raw.workspaces), ([path, entry]) =>
    Str.isEmpty(path) ? [] : [{ path, entry, name: workspaceNameOf({ path, name: entry.name }) }]
  )
}

const packageRows = (raw: BunLockfileRaw): ReadonlyArray<BunPackageRow> => {
  if (P.isUndefined(raw.packages)) return []
  return A.flatMap(R.toEntries(raw.packages), ([key, tuple]) =>
    Str.isEmpty(key)
      ? []
      : O.toArray(
          O.zipWith(
            installNameOf(key),
            O.flatMap(O.filter(A.get(tuple, 0), P.isString), splitNameVersion),
            (installName, { name, version }) => ({ key, tuple, name, installName, version })
          )
        )
  )
}

const toFields = Effect.fn("BunLockfile.toFields")(function* (
  raw: BunLockfileRaw
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const positionKeys = MutableHashSet.fromIterable(P.isUndefined(raw.packages) ? [] : R.keys(raw.packages))
  const workspaces = workspaceRows(raw)
  const workspaceNames = HashSet.fromIterable(A.map(workspaces, (row) => row.name))
  const workspaceIdOf = (row: BunWorkspaceRow): string =>
    MutableHashSet.has(positionKeys, row.name) ? row.name : row.path
  const externals = A.filter(packageRows(raw), (row) => !HashSet.has(workspaceNames, row.name))
  const instanceIds = MutableHashSet.fromIterable(
    A.appendAll(
      A.map(workspaces, workspaceIdOf),
      A.map(externals, (row) => row.key)
    )
  )
  const workspacePackages = A.map(workspaces, (row) => {
    const instanceId = workspaceIdOf(row)
    const peers = peerDeclarations(row.entry.peerDependencies, undefined, row.entry.optionalPeers)
    return ResolvedPackage.make({
      name: row.name,
      version: P.isUndefined(row.entry.version) ? "0.0.0" : row.entry.version,
      instanceId,
      isWorkspace: true,
      relativePath: row.path,
      peerDependencies: peers.peerDependencies,
      peerDependenciesMeta: peers.peerDependenciesMeta,
      resolved: resolveBunEdges({ key: instanceId, sections: workspaceSections(row.entry), positionKeys, instanceIds })
    })
  })
  const externalPackages = yield* Effect.forEach(
    externals,
    (row) => externalPackage({ row, keys: positionKeys, instanceIds }),
    { concurrency: 1 }
  )
  return LockfileFields.make({
    lockfileVersion: String(raw.lockfileVersion),
    packages: A.appendAll(workspacePackages, externalPackages),
    workspaceDependencies: extractWorkspaceDeps(
      MutableHashMap.fromIterable(A.map(workspaces, (row) => [row.name, workspaceEntryOf(row.entry)] as const)),
      workspaceNames
    ),
    importers: bunImporters(raw),
    extension: bunExtension(raw)
  })
})

const bunImporters = (raw: BunLockfileRaw): ReadonlyArray<LockfileImporter> => {
  if (P.isUndefined(raw.workspaces)) return []
  return A.map(R.toEntries(raw.workspaces), ([path, entry]) =>
    LockfileImporter.make({
      path: Str.isEmpty(path) ? "." : path,
      dependencies: importerDependencies(entry, (specifier) => ({ specifier }))
    })
  )
}

const bunExtension = (raw: BunLockfileRaw): BunExtension =>
  BunExtension.make(
    O.getSomesStruct({
      catalog: O.fromUndefinedOr(raw.catalog),
      catalogs: O.fromUndefinedOr(raw.catalogs),
      overrides: O.fromUndefinedOr(raw.overrides),
      trustedDependencies: O.fromUndefinedOr(raw.trustedDependencies)
    })
  )

const TUPLE_INFO_INDEX = 2
const TUPLE_INTEGRITY_INDEX = 3

const rawIntegrityAt = (tuple: ReadonlyArray<unknown>): string | undefined => {
  const item = O.filter(A.get(tuple, TUPLE_INTEGRITY_INDEX), P.isString)
  if (O.isSome(item)) return item.value
  return undefined
}

const externalPackage = Effect.fnUntraced(function* (input: {
  readonly row: BunPackageRow
  readonly keys: MutableHashSet.MutableHashSet<string>
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
}): Effect.fn.Return<ResolvedPackage, ParseFailure> {
  const integrity = yield* toIntegrityHash(rawIntegrityAt(input.row.tuple))
  const info = O.flatMap(A.get(input.row.tuple, TUPLE_INFO_INDEX), readBunPackageInfo)
  const peers = O.match(info, {
    onNone: () => peerDeclarations(undefined, undefined, undefined),
    onSome: (value) => peerDeclarations(value.peerDependencies, undefined, value.optionalPeers)
  })
  const alias = O.liftPredicate(input.row.installName, (installName) => installName !== input.row.name)
  return ResolvedPackage.make({
    name: input.row.name,
    version: input.row.version,
    instanceId: input.row.key,
    ...O.getSomesStruct({ integrity, alias }),
    isWorkspace: false,
    peerDependencies: peers.peerDependencies,
    peerDependenciesMeta: peers.peerDependenciesMeta,
    resolved: resolveBunEdges({
      key: input.row.key,
      sections: infoSections(info),
      positionKeys: input.keys,
      instanceIds: input.instanceIds
    })
  })
})
