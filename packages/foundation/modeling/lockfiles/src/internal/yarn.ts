/**
 * Yarn Berry `yarn.lock` (YAML) parser normalizing soft-link workspaces, descriptor-to-locator edges, and peer
 * declarations into {@link LockfileFields}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as O from "@beep/utils/Option"

import { ResolvedPackage } from "../ResolvedPackage.schema.ts"
import { selectSoleDocument } from "./documents.ts"
import { $I } from "./identity.ts"
import type { DependencyMap, ParseFailure, ResolvedEdges, WorkspaceEntry } from "./shared.ts"
import {
  LockfileFields,
  extractWorkspaceDeps,
  partitionEdges,
  peerDeclarations,
  toIntegrityHash,
  validationFailure,
  workspaceEntryOf
} from "./shared.ts"

const YarnLockfileRaw = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("YarnLockfileRaw", {
    description:
      "Yarn Berry entry map retaining unknown values for per-entry and metadata decoding; a classic v1 file's scalar entries fail the entry decode."
  }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

const YarnDepRecord = S.optionalKey(S.Record(S.String, S.String)).pipe(
  $I.annotate("YarnDepRecord", { description: "Optional dependency names and their declared specifier strings." })
)

class YarnEntry extends S.Opaque<YarnEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Recorded package version or resolved dependency version." })
    ),
    resolution: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Optional package resolution metadata." })),
    dependencies: YarnDepRecord.pipe(
      S.annotateKey({ description: "Declared runtime dependencies keyed by package name." })
    ),
    devDependencies: YarnDepRecord.pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    peerDependencies: YarnDepRecord.pipe(
      S.annotateKey({ description: "Declared peer dependencies keyed by package name." })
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
    optionalDependencies: YarnDepRecord.pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    ),
    checksum: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded Yarn package cache checksum." })),
    languageName: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded Yarn package language." })),
    linkType: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Recorded Yarn link type, including soft workspace links." })
    ),
    bin: S.optionalKey(S.Unknown).pipe(S.annotateKey({ description: "Raw Yarn executable metadata left permissive." }))
  }).pipe(
    $I.annotate("YarnEntry", {
      description: "Permissive Yarn Berry package entry with resolution, dependency and checksum data."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(YarnEntry)
}

class YarnMetadata extends S.Opaque<YarnMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.optionalKey(S.Union([S.String, S.Finite])).pipe(
      S.annotateKey({ description: "Recorded package version or resolved dependency version." })
    )
  }).pipe(
    $I.annotate("YarnMetadata", {
      description: "Optional Yarn Berry lockfile version metadata; a non-finite number fails decoding."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(YarnMetadata)
}

/**
 * Parse yarn Berry `yarn.lock` content into the unified field bundle.
 *
 * **Details**
 *
 * Yarn Berry lockfiles are YAML with a flat key structure where each key encodes package name and resolution
 * descriptors (for example `"@scope/name@npm:^1.0.0"`); workspace entries carry `linkType: "soft"`.
 *
 * **Example** (Read Yarn Berry metadata)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { parseYarn } from "./yarn.ts"
 *
 * Effect.runSync(parseYarn("__metadata:\n  version: 8")).lockfileVersion // => "8"
 * ```
 *
 * @category converting
 */
export const parseYarn = Effect.fn("YarnLockfile.parse")(function* (
  content: string
): Effect.fn.Return<LockfileFields, ParseFailure> {
  const { document } = yield* selectSoleDocument(content)
  const raw = yield* YarnLockfileRaw.decodeUnknownEffect(document).pipe(Effect.mapError(validationFailure))
  const lockfileVersion = yield* yarnLockfileVersion(raw.__metadata)
  const decoded = yield* Effect.forEach(
    A.filter(R.toEntries(raw), ([key]) => key !== "__metadata"),
    ([key, value]) =>
      YarnEntry.decodeUnknownEffect(value).pipe(
        Effect.mapBoth({ onFailure: validationFailure, onSuccess: (entry) => [key, entry] as const })
      ),
    { concurrency: 1 }
  )
  return yield* toFields({ lockfileVersion, decoded: MutableHashMap.fromIterable(decoded) })
})

const yarnLockfileVersion = (metadata: unknown): Effect.Effect<string, ParseFailure> =>
  YarnMetadata.decodeUnknownEffect(P.isUndefined(metadata) ? {} : metadata).pipe(
    Effect.mapBoth({
      onFailure: validationFailure,
      onSuccess: ({ version }) => (P.isUndefined(version) ? "unknown" : String(version))
    })
  )

interface YarnRow {
  readonly key: string
  readonly entry: YarnEntry
  readonly name: string
  readonly instanceId: string
}

const locatorOf = (input: { readonly key: string; readonly entry: YarnEntry }): string =>
  P.isNotUndefined(input.entry.resolution) ? input.entry.resolution : A.headNonEmpty(Str.split(input.key, ", "))

const locatorIndex = (
  entries: ReadonlyArray<readonly [string, YarnEntry]>
): MutableHashMap.MutableHashMap<string, string> =>
  MutableHashMap.fromIterable(
    A.flatMap(entries, ([key, entry]) => {
      const locator = locatorOf({ key, entry })
      return Str.isEmpty(locator)
        ? []
        : A.flatMap(Str.split(key, ", "), (descriptor) =>
            Str.isEmpty(descriptor) ? [] : [[descriptor, locator] as const]
          )
    })
  )

const toFields = Effect.fn("YarnLockfile.toFields")(function* (input: {
  readonly lockfileVersion: string
  readonly decoded: MutableHashMap.MutableHashMap<string, YarnEntry>
}): Effect.fn.Return<LockfileFields, ParseFailure> {
  const entries = A.fromIterable(input.decoded)
  const locators = locatorIndex(entries)
  const rows = A.flatMap(entries, ([key, entry]) =>
    O.toArray(
      O.map(extractYarnPackageName(key), (name): YarnRow => ({
        key,
        entry,
        name,
        instanceId: locatorOf({ key, entry })
      }))
    )
  )
  const instanceIds = HashSet.fromIterable(A.flatMap(rows, (row) => (isEmittedRow(row) ? [row.instanceId] : [])))
  const packages = yield* Effect.forEach(rows, (row) => yarnPackage({ row, locators, instanceIds }), {
    concurrency: 1
  })
  const workspaceEntries = MutableHashMap.fromIterable(
    A.flatMap(rows, (row) =>
      isSoftLink(row.entry) && isEmittedRow(row) ? [[row.name, yarnWorkspaceEntry(row.entry)] as const] : []
    )
  )
  return LockfileFields.make({
    lockfileVersion: input.lockfileVersion,
    packages: A.flatten(packages),
    workspaceDependencies: extractWorkspaceDeps(
      workspaceEntries,
      HashSet.fromIterable(A.flatMap(rows, (row) => (isSoftLink(row.entry) ? [row.name] : [])))
    ),
    importers: []
  })
})

const isEmittedRow = (row: YarnRow): boolean => Str.isNonEmpty(row.instanceId)

const isSoftLink = (entry: YarnEntry): boolean => entry.linkType === "soft"

const yarnWorkspaceEntry = (entry: YarnEntry): WorkspaceEntry.Encoded =>
  workspaceEntryOf({
    ...O.getSomesStruct({
      dependencies: O.fromUndefinedOr(cleanYarnDeps(entry.dependencies)),
      devDependencies: O.fromUndefinedOr(cleanYarnDeps(entry.devDependencies)),
      peerDependencies: O.fromUndefinedOr(cleanYarnDeps(entry.peerDependencies)),
      optionalDependencies: O.fromUndefinedOr(cleanYarnDeps(entry.optionalDependencies))
    })
  })

const yarnPackage = Effect.fnUntraced(function* (input: {
  readonly row: YarnRow
  readonly locators: MutableHashMap.MutableHashMap<string, string>
  readonly instanceIds: HashSet.HashSet<string>
}): Effect.fn.Return<ReadonlyArray<ResolvedPackage>, ParseFailure> {
  const isWorkspace = isSoftLink(input.row.entry)
  const integrity = yield* toIntegrityHash(input.row.entry.checksum)
  const plainPeerRanges = input.row.entry.peerDependencies
  if (!isEmittedRow(input.row)) return A.empty()
  const peers = peerDeclarations(plainPeerRanges, input.row.entry.peerDependenciesMeta, undefined)
  const edges = resolveYarnEdges({ entry: input.row.entry, locators: input.locators, instanceIds: input.instanceIds })
  return [
    ResolvedPackage.make({
      name: input.row.name,
      version: P.isUndefined(input.row.entry.version) ? "0.0.0" : input.row.entry.version,
      instanceId: input.row.instanceId,
      ...O.getSomesStruct({
        integrity,
        relativePath: isWorkspace ? extractYarnWorkspacePath(input.row.key) : O.none<string>()
      }),
      isWorkspace,
      peerDependencies: peers.peerDependencies,
      peerDependenciesMeta: peers.peerDependenciesMeta,
      resolved: edges.resolved,
      unresolvedEdges: edges.unresolvedEdges
    })
  ]
})

const resolveYarnEdges = (input: {
  readonly entry: YarnEntry
  readonly locators: MutableHashMap.MutableHashMap<string, string>
  readonly instanceIds: HashSet.HashSet<string>
}): ResolvedEdges.Encoded =>
  partitionEdges(
    A.flatMap([input.entry.dependencies, input.entry.optionalDependencies], (section) =>
      P.isUndefined(section)
        ? []
        : A.map(
            R.toEntries(section),
            ([name, range]) =>
              [
                name,
                O.filter(MutableHashMap.get(input.locators, `${name}@${range}`), (locator) =>
                  HashSet.has(input.instanceIds, locator)
                )
              ] as const
          )
    )
  )

const PATCH_PROTOCOL = "@patch:"
const NPM_PROTOCOL = "@npm:"
const WORKSPACE_PROTOCOL = "@workspace:"

const isPositive = (index: number): boolean => index > 0

const lastProtocolIndex = (descriptor: string): O.Option<number> =>
  A.match(A.getSomes([Str.lastIndexOf(NPM_PROTOCOL)(descriptor), Str.lastIndexOf(WORKSPACE_PROTOCOL)(descriptor)]), {
    onEmpty: O.none,
    onNonEmpty: (indexes) => O.some(A.max(indexes, Num.Order))
  })

const extractYarnPackageName = (key: string): O.Option<string> => {
  const descriptor = A.headNonEmpty(Str.split(key, ", "))
  return pipe(
    Str.indexOf(PATCH_PROTOCOL)(descriptor),
    O.filter(isPositive),
    O.orElse(() => O.filter(lastProtocolIndex(descriptor), isPositive)),
    O.map((index) => Str.slice(0, index)(descriptor))
  )
}

const extractYarnWorkspacePath = (key: string): O.Option<string> =>
  A.findFirst(Str.split(key, ", "), (descriptor) =>
    pipe(
      Str.lastIndexOf(WORKSPACE_PROTOCOL)(descriptor),
      O.map((index) => Str.slice(index + WORKSPACE_PROTOCOL.length)(descriptor)),
      O.filter((path) => Str.isNonEmpty(path) && path !== "*")
    )
  )

const cleanYarnDeps = (deps: DependencyMap | undefined): DependencyMap | undefined =>
  P.isUndefined(deps)
    ? undefined
    : R.fromEntries(
        A.map(
          R.toEntries(deps),
          ([name, value]) => [name, Str.startsWith("npm:")(value) ? Str.slice(4)(value) : value] as const
        )
      )
