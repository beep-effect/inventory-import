/**
 * npm `package-lock.json` (lockfileVersion 3+) parser normalizing workspace links, installed package positions, and
 * node resolution edges into {@link LockfileFields}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as O from "@beep/utils/Option"

import { LockfileImporter } from "../LockfileImporter.schema.ts"
import { ResolvedPackage } from "../ResolvedPackage.schema.ts"
import { $I } from "./identity.ts"
import type { DependencyMap, ParseFailure } from "./shared.ts"
import {
  LockfileFields,
  extractWorkspaceDeps,
  importerDependencies,
  peerDeclarations,
  requireLockfileVersion,
  resolveByCandidates,
  sectionNames,
  slashPrefixes,
  syntaxFailure,
  toIntegrityHash,
  validationFailure,
  workspaceEntryOf
} from "./shared.ts"

const NpmDepRecord = S.optionalKey(S.Record(S.String, S.String)).pipe(
  $I.annotate("NpmDepRecord", { description: "Optional dependency names and their declared specifier strings." })
)

const NpmPeerMetaRecord = S.optionalKey(
  S.Record(
    S.String,
    S.Struct({
      optional: S.optionalKey(S.Boolean).pipe(
        S.annotateKey({ description: "Whether this peer dependency is optional." })
      )
    })
  )
).pipe(
  $I.annotate("NpmPeerMetaRecord", {
    description: "Optional per-peer metadata recording whether a peer is optional."
  })
)

class NpmPackageEntry extends S.Opaque<NpmPackageEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded package or workspace name." })),
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Recorded package version or resolved dependency version." })
    ),
    resolved: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Recorded resolution location or resolved instance ids keyed by dependency name."
      })
    ),
    integrity: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded subresource integrity hash." })),
    link: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether this package entry links to a workspace." })
    ),
    dev: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether npm marks the package as development-only." })
    ),
    dependencies: NpmDepRecord.pipe(
      S.annotateKey({ description: "Declared runtime dependencies keyed by package name." })
    ),
    devDependencies: NpmDepRecord.pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    peerDependencies: NpmDepRecord.pipe(
      S.annotateKey({
        description: "Declared peer dependencies keyed by package name."
      })
    ),
    peerDependenciesMeta: NpmPeerMetaRecord.pipe(
      S.annotateKey({
        description: "Optionality metadata keyed by peer dependency name."
      })
    ),
    optionalDependencies: NpmDepRecord.pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    )
  }).pipe(
    $I.annotate("NpmPackageEntry", {
      description: "Permissive npm package entry with identity, resolution and dependency sections."
    })
  )
) {}

class NpmVersionProbe extends S.Opaque<NpmVersionProbe, { readonly brand: unique symbol }>()(
  S.Struct({
    lockfileVersion: S.Union([S.Finite, S.String]).pipe(
      S.annotateKey({
        description: "Recorded format version, preserved verbatim before gating or string conversion."
      })
    )
  }).pipe(
    $I.annotate("NpmVersionProbe", {
      description: "Version-only npm boundary read before decoding the supported package-map shape."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(NpmVersionProbe)
}

class NpmLockfileRaw extends S.Opaque<NpmLockfileRaw, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded package or workspace name." })),
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Recorded package version or resolved dependency version." })
    ),
    lockfileVersion: S.Union([S.Finite, S.String]).pipe(
      S.annotateKey({
        description: "Recorded format version, preserved verbatim before gating or string conversion."
      })
    ),
    requires: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether npm records that this lockfile requires dependencies."
      })
    ),
    packages: S.Record(S.String, NpmPackageEntry).pipe(
      S.annotateKey({ description: "Resolved package entries in lockfile traversal order." })
    )
  }).pipe(
    $I.annotate("NpmLockfileRaw", {
      description: "Permissive package-lock document containing a version and installed package entries."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(NpmLockfileRaw)
}

const NODE_MODULES_PREFIX = "node_modules/"
const NESTED_NODE_MODULES = "/node_modules/"

const packageNameStart = (key: string): O.Option<number> => {
  const nested = Str.lastIndexOf(NESTED_NODE_MODULES)(key)
  if (O.isSome(nested)) return O.some(nested.value + NESTED_NODE_MODULES.length)
  return Str.startsWith(NODE_MODULES_PREFIX)(key) ? O.some(NODE_MODULES_PREFIX.length) : O.none()
}

const installPath = (prefix: string, name: string): string =>
  Str.isEmpty(prefix) ? `${NODE_MODULES_PREFIX}${name}` : `${prefix}${NESTED_NODE_MODULES}${name}`

const resolveNpmEdges = (input: {
  readonly start: string
  readonly sections: ReadonlyArray<DependencyMap | undefined>
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
}): Record<string, string> => {
  const names = sectionNames(input.sections)
  if (MutableHashSet.size(names) === 0) return {}
  const prefixes = A.append(A.prepend(A.reverse(slashPrefixes(input.start)), input.start), "")
  return resolveByCandidates(names, prefixes, installPath, input.instanceIds)
}

const entrySections = (entry: NpmPackageEntry | undefined): ReadonlyArray<DependencyMap | undefined> => [
  entry?.dependencies,
  entry?.devDependencies,
  entry?.optionalDependencies,
  entry?.peerDependencies
]

const NpmJsonText = S.fromJsonString(S.Unknown).pipe(
  $I.annotate("NpmJsonText", { description: "Raw JSON text decoded before npm lockfile version gating." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

/**
 * Parse npm `package-lock.json` content into the unified field bundle (`lockfileVersion` 3 and newer).
 *
 * **Details**
 *
 * `lockfileVersion` 2 and older fail typed at `Validation` before shape decoding. Malformed JSON fails at `Syntax`.
 *
 * **Example** (Parse an empty npm package map)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { parseNpm } from "./npm.ts"
 *
 * Effect.runSync(parseNpm('{"lockfileVersion":3,"packages":{}}')).lockfileVersion // => "3"
 * ```
 *
 * @category converting
 */
export const parseNpm = Effect.fn("NpmLockfile.parse")(function* (
  content: string
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const raw = yield* NpmJsonText.decodeEffect(content).pipe(Effect.mapError(syntaxFailure))
  const probe = yield* NpmVersionProbe.decodeUnknownEffect(raw).pipe(Effect.mapError(validationFailure))
  yield* requireLockfileVersion("npm", probe.lockfileVersion)
  const validated = yield* NpmLockfileRaw.decodeUnknownEffect(raw).pipe(Effect.mapError(validationFailure))
  return yield* toFields(validated)
})

interface NpmLinkRow {
  readonly _tag: "Link"
  readonly key: string
  readonly name: string
  readonly resolved: string | undefined
  readonly resolvedEntry: NpmPackageEntry | undefined
}

interface NpmPackageRow {
  readonly _tag: "Package"
  readonly key: string
  readonly name: string
  readonly alias: O.Option<string>
  readonly version: string
  readonly entry: NpmPackageEntry
}

type NpmRow = NpmLinkRow | NpmPackageRow

const packageRow = (input: {
  readonly key: string
  readonly keyName: string
  readonly entry: NpmPackageEntry
}): O.Option<NpmRow> => {
  if (Str.isEmpty(input.keyName) || P.isUndefined(input.entry.version)) return O.none()
  const name = P.isUndefined(input.entry.name) || Str.isEmpty(input.entry.name) ? input.keyName : input.entry.name
  const alias = O.liftPredicate(input.keyName, (installName) => installName !== name)
  return O.some({
    _tag: "Package",
    key: input.key,
    name,
    alias,
    version: input.entry.version,
    entry: input.entry
  })
}

const resolveLinkName = (input: {
  readonly resolvedEntry: NpmPackageEntry | undefined
  readonly entry: NpmPackageEntry
  readonly keyName: string
}): string => {
  if (P.isNotUndefined(input.resolvedEntry) && P.isNotUndefined(input.resolvedEntry.name)) {
    return input.resolvedEntry.name
  }
  if (P.isNotUndefined(input.entry.name)) return input.entry.name
  return input.keyName
}

const linkRow = (input: {
  readonly raw: NpmLockfileRaw
  readonly key: string
  readonly keyName: string
  readonly entry: NpmPackageEntry
}): O.Option<NpmRow> => {
  const resolvedEntryOption = O.flatMap(O.fromUndefinedOr(input.entry.resolved), (resolved) =>
    R.get(input.raw.packages, resolved)
  )
  const resolvedEntry = O.isSome(resolvedEntryOption) ? resolvedEntryOption.value : undefined
  const name = resolveLinkName({ resolvedEntry, entry: input.entry, keyName: input.keyName })
  return Str.isEmpty(name)
    ? O.none()
    : O.some({ _tag: "Link", key: input.key, name, resolved: input.entry.resolved, resolvedEntry })
}

const npmRow = (input: {
  readonly raw: NpmLockfileRaw
  readonly key: string
  readonly entry: NpmPackageEntry
}): O.Option<NpmRow> =>
  O.flatMap(packageNameStart(input.key), (start): O.Option<NpmRow> => {
    const keyName = Str.slice(start)(input.key)
    return input.entry.link === true
      ? linkRow({ raw: input.raw, key: input.key, keyName, entry: input.entry })
      : packageRow({ key: input.key, keyName, entry: input.entry })
  })

const workspaceDirectoryOf = (row: NpmLinkRow): O.Option<string> =>
  O.filter(O.fromUndefinedOr(row.resolved), Str.isNonEmpty)

const linkPackage = (input: {
  readonly row: NpmLinkRow
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
}): ResolvedPackage => {
  const directory = workspaceDirectoryOf(input.row)
  const start = O.isSome(directory) ? directory.value : input.row.key
  const version =
    P.isNotUndefined(input.row.resolvedEntry) && P.isNotUndefined(input.row.resolvedEntry.version)
      ? input.row.resolvedEntry.version
      : "0.0.0"
  const peers = peerDeclarations(
    input.row.resolvedEntry?.peerDependencies,
    input.row.resolvedEntry?.peerDependenciesMeta,
    undefined
  )
  return ResolvedPackage.make({
    name: input.row.name,
    version,
    instanceId: input.row.key,
    isWorkspace: true,
    ...O.getSomesStruct({ relativePath: O.fromUndefinedOr(input.row.resolved) }),
    peerDependencies: peers.peerDependencies,
    peerDependenciesMeta: peers.peerDependenciesMeta,
    resolved: resolveNpmEdges({
      start,
      sections: entrySections(input.row.resolvedEntry),
      instanceIds: input.instanceIds
    })
  })
}

const regularPackage = (input: {
  readonly row: NpmPackageRow
  readonly instanceIds: MutableHashSet.MutableHashSet<string>
}): Effect.Effect<ResolvedPackage, ParseFailure> => {
  const peers = peerDeclarations(input.row.entry.peerDependencies, input.row.entry.peerDependenciesMeta, undefined)
  return Effect.map(toIntegrityHash(input.row.entry.integrity), (integrity) =>
    ResolvedPackage.make({
      name: input.row.name,
      version: input.row.version,
      instanceId: input.row.key,
      ...O.getSomesStruct({ integrity, alias: input.row.alias }),
      isWorkspace: false,
      dependencies: P.isUndefined(input.row.entry.dependencies) ? {} : input.row.entry.dependencies,
      peerDependencies: peers.peerDependencies,
      peerDependenciesMeta: peers.peerDependenciesMeta,
      resolved: resolveNpmEdges({
        start: input.row.key,
        sections: entrySections(input.row.entry),
        instanceIds: input.instanceIds
      })
    })
  )
}

const importerOf = (input: { readonly path: string; readonly entry: NpmPackageEntry | undefined }): LockfileImporter =>
  LockfileImporter.make({
    path: input.path,
    dependencies: P.isUndefined(input.entry) ? [] : importerDependencies(input.entry, (specifier) => ({ specifier }))
  })

const npmImporters = (input: {
  readonly raw: NpmLockfileRaw
  readonly links: ReadonlyArray<NpmLinkRow>
}): ReadonlyArray<LockfileImporter> =>
  A.appendAll(
    O.toArray(O.map(R.get(input.raw.packages, ""), (root) => importerOf({ path: ".", entry: root }))),
    A.flatMap(input.links, (row) =>
      O.toArray(O.map(workspaceDirectoryOf(row), (path) => importerOf({ path, entry: row.resolvedEntry })))
    )
  )

const isLink = (row: NpmRow): row is NpmLinkRow => row._tag === "Link"

const toFields = Effect.fn("NpmLockfile.toFields")(function* (
  raw: NpmLockfileRaw
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const rows = A.flatMap(R.toEntries(raw.packages), ([key, entry]) => O.toArray(npmRow({ raw, key, entry })))
  const links = A.filter(rows, isLink)
  const instanceIds = MutableHashSet.fromIterable(A.map(rows, (row) => row.key))
  const packages: Array<ResolvedPackage> = []
  for (const row of rows) {
    packages.push(row._tag === "Link" ? linkPackage({ row, instanceIds }) : yield* regularPackage({ row, instanceIds }))
  }
  const workspaceEntries = MutableHashMap.fromIterable(
    A.flatMap(links, (row) =>
      P.isUndefined(row.resolvedEntry) ? [] : [[row.name, workspaceEntryOf(row.resolvedEntry)] as const]
    )
  )
  return LockfileFields.make({
    lockfileVersion: String(raw.lockfileVersion),
    packages,
    workspaceDependencies: extractWorkspaceDeps(
      workspaceEntries,
      HashSet.fromIterable(A.map(links, (row) => row.name))
    ),
    importers: npmImporters({ raw, links })
  })
})
