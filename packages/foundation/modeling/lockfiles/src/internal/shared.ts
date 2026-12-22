/**
 * Shared internal schemas, parsing helpers, edge resolution, and version gating used across all lockfile format
 * parsers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DependencyField } from "@beep/npm-spec/DependencySection"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import type { IntegrityHashBrand } from "@beep/npm-spec/IntegrityHash"
import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import { withStatics } from "@beep/schema/SchemaUtils"
import * as O from "@beep/utils/Option"

import type { ImporterDependency } from "../ImporterDependency.schema.ts"
import { FramingReason } from "../LockfileFormat.ts"
import { LockfileImporter } from "../LockfileImporter.schema.ts"
import { LockfileExtension } from "../PnpmExtension.schema.ts"
import { ResolvedPackage } from "../ResolvedPackage.schema.ts"
import { unsupportedLockfileVersion } from "../UnsupportedLockfileVersion.ts"
import { WorkspaceDependency } from "../WorkspaceDependency.schema.ts"
import { $I } from "./identity.ts"
import { lockfileStatics, peerMetaEntrySchema } from "./statics.ts"

/**
 * The four dependency sections of a manifest, in a stable order.
 *
 * **Details**
 *
 * Each entry is both the manifest field name to read and the `DependencyField` it maps to. Consumed by
 * {@link extractWorkspaceDeps} and by the pnpm, bun, and npm importer builders.
 *
 * **Example** (Inspect dependency section order)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { DEP_TYPES } from "./shared.ts"
 *
 * A.join(DEP_TYPES, ", ") // => "dependencies, devDependencies, peerDependencies, optionalDependencies"
 * ```
 *
 * @category constants
 */
export const DEP_TYPES = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const

/**
 * Coerce a raw lockfile integrity string to the `IntegrityHash` brand, which recognizes SRI (`<algo>-<base64>`),
 * corepack (`<algo>.<hex>`) and yarn (`<cachekey>/<hex>`) textual forms.
 *
 * **Details**
 *
 * Absence (`undefined`) succeeds with `Option.none()`, so the caller omits the field. A present but unparseable
 * integrity fails through {@link validationFailure}, never silently dropping a corrupt value.
 *
 * **Example** (Preserve absent integrity)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { toIntegrityHash } from "./shared.ts"
 *
 * toIntegrityHash(undefined).pipe(Effect.runSync, O.isNone) // => true
 * ```
 *
 * @category converting
 */
export const toIntegrityHash = (raw: string | undefined): Effect.Effect<O.Option<IntegrityHashBrand>, ParseFailure> =>
  P.isUndefined(raw)
    ? Effect.succeedNone
    : IntegrityHash.decodeEffect(raw).pipe(
        Effect.mapBoth({
          onFailure: validationFailure,
          onSuccess: O.some
        })
      )

/**
 * A recorded pnpm version or key split at its peer-disambiguation suffix.
 *
 * **Example** (Validate a split peer suffix)
 *
 * ```ts
 * import { PeerSuffixSplit } from "./shared.ts"
 *
 * PeerSuffixSplit.is({ plain: "1.0.0", peerSuffix: "(effect@4.0.0)" }) // => true
 * ```
 *
 * @see {@link PeerSuffixSplit.Encoded} for the `plain` and `peerSuffix` fields
 * @category models
 */
export class PeerSuffixSplit extends S.Opaque<PeerSuffixSplit, { readonly brand: unique symbol }>()(
  S.Struct({
    plain: S.String.pipe(
      S.annotateKey({
        description: "The recorded string with its trailing peer groups removed; empty when it is only groups."
      })
    ),
    peerSuffix: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The raw trailing run of balanced parenthesized peer groups, present only when recorded."
      })
    )
  }).pipe(
    $I.annotate("PeerSuffixSplit", {
      description: "A recorded pnpm version or key split at its peer-disambiguation suffix."
    })
  )
) {
  /**
   * Decodes an encoded {@link PeerSuffixSplit} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PeerSuffixSplit)

  /**
   * Encodes a {@link PeerSuffixSplit} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PeerSuffixSplit)

  /**
   * Structural equivalence over two {@link PeerSuffixSplit} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PeerSuffixSplit)

  /**
   * Guards whether an unknown value is a {@link PeerSuffixSplit}.
   *
   * @category predicates
   */
  static readonly is = S.is(PeerSuffixSplit)
}

export declare namespace PeerSuffixSplit {
  /**
   * `PeerSuffixSplit` as it is encoded.
   *
   * @see {@link PeerSuffixSplit} for the schema that checks the `plain` and `peerSuffix` fields
   * @category models
   */
  export interface Encoded {
    readonly plain: string
    readonly peerSuffix?: string
  }
}

const trailingGroupsStart = (raw: string): O.Option<number> => {
  let open = 1
  for (let index = raw.length - 2; index >= 0; index--) {
    const char = raw[index]
    if (char === "(") open--
    else if (char === ")") open++
    else if (open === 0) return O.some(index + 1)
  }
  return open === 0 ? O.some(0) : O.none()
}

/**
 * Split pnpm's peer-disambiguation suffix off a recorded string: the maximal trailing run of balanced parenthesized
 * groups, found by scanning back from the end.
 *
 * **Details**
 *
 * Handles both bare versions (`"1.0.0(effect@4.0.0)"`) and `name@version` snapshot keys
 * (`"fdir@6.5.0(picomatch@4.0.4)"`), as well as nested chains (`"(a@1(b@2))(c@3)"`). pnpm suffixes `file:` resolutions
 * whenever the package declares peers, so the rule applies to protocol versions too. `link:` is never suffixed by pnpm,
 * so strings starting with `link:` pass through untouched. An unbalanced suffix passes through untouched.
 *
 * **Example** (Separate a peer chain from its version)
 *
 * ```ts
 * import { splitPeerSuffix } from "./shared.ts"
 *
 * const split = splitPeerSuffix("1.0.0(effect@4.0.0)")
 * const parts = [split.plain, split.peerSuffix]
 * parts // => ["1.0.0", "(effect@4.0.0)"]
 * ```
 *
 * @category converting
 */
export const splitPeerSuffix = (raw: string): PeerSuffixSplit.Encoded =>
  Str.startsWith("link:")(raw) || !Str.endsWith(")")(raw)
    ? { plain: raw }
    : O.match(trailingGroupsStart(raw), {
        onNone: () => ({ plain: raw }),
        onSome: (start) => ({ plain: Str.slice(0, start)(raw), peerSuffix: Str.slice(start)(raw) })
      })

/**
 * A lockfile `name@version` key split at its separator.
 *
 * **Example** (Validate a split identity)
 *
 * ```ts
 * import { NameVersion } from "./shared.ts"
 *
 * NameVersion.is({ name: "@scope/lib", version: "1.2.3" }) // => true
 * ```
 *
 * @see {@link NameVersion.Encoded} for the `name` and `version` fields
 * @category models
 */
export class NameVersion extends S.Opaque<NameVersion, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package name before the separating `@`." })),
    version: S.String.pipe(S.annotateKey({ description: "Everything after the separating `@`, verbatim." }))
  }).pipe($I.annotate("NameVersion", { description: "A lockfile `name@version` key split at its separator." }))
) {
  /**
   * Decodes an encoded {@link NameVersion} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(NameVersion)

  /**
   * Encodes a {@link NameVersion} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(NameVersion)

  /**
   * Structural equivalence over two {@link NameVersion} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(NameVersion)

  /**
   * Guards whether an unknown value is a {@link NameVersion}.
   *
   * @category predicates
   */
  static readonly is = S.is(NameVersion)
}

export declare namespace NameVersion {
  /**
   * `NameVersion` as it is encoded.
   *
   * @see {@link NameVersion} for the schema that checks the `name` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
  }
}

/**
 * Split a `name@version` key at the first `@` after a scoped name's leading one.
 *
 * **Details**
 *
 * A package name holds no other `@`, while the version part may (`file:../@scope/lib`), so the last `@` is the wrong
 * boundary. Returns `Option.none()` for a key with no separator after its first character (`"@"`, `"@scope/"`, a bare
 * name).
 *
 * **Example** (Split a scoped package identity)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { splitNameVersion } from "./shared.ts"
 *
 * O.map(splitNameVersion("@scope/lib@1.2.3"), (nv) => nv.name) // => O.some("@scope/lib")
 * ```
 *
 * @category converting
 */
export const splitNameVersion = (key: string): O.Option<NameVersion.Encoded> =>
  O.map(Str.indexOf("@")(Str.slice(1)(key)), (index) => ({
    name: Str.slice(0, index + 1)(key),
    version: Str.slice(index + 2)(key)
  }))

/**
 * The install name a bun `packages` key records: the last path segment, joined to the one before it when that one is a
 * scope, or `Option.none()` when the last segment is empty.
 *
 * **Details**
 *
 * bun keys a nested install `<parent-key>/<name>`, and a scoped name spans two segments, so `"a/@scope/b"` installs
 * `@scope/b` and `"a/b"` installs `b`. A key ending in `/` names no install position and yields `Option.none()`.
 *
 * **Example** (Read the install name of a nested scoped key)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { installNameOf } from "./shared.ts"
 *
 * installNameOf("string-width-cjs/@scope/inner") // => O.some("@scope/inner")
 * ```
 *
 * @category converting
 */
export const installNameOf = (key: string): O.Option<string> => {
  const segments = Str.split("/")(key)
  return O.map(O.liftPredicate(A.lastNonEmpty(segments), Str.isNonEmpty), (last) =>
    A.get(segments, A.length(segments) - 2).pipe(
      O.filter(Str.startsWith("@")),
      O.match({
        onNone: () => last,
        onSome: (scope) => `${scope}/${last}`
      })
    )
  )
}

const recordedVersion = (version: string | undefined): { readonly version?: string; readonly peerSuffix?: string } => {
  if (P.isUndefined(version)) return {}
  const resolved = splitPeerSuffix(version)
  return Str.isEmpty(resolved.plain)
    ? {}
    : { version: resolved.plain, ...O.getSomesStruct({ peerSuffix: O.fromUndefinedOr(resolved.peerSuffix) }) }
}

type ImporterDependencyInput = Omit<ImporterDependency, "brand">

const buildImporterDependency = (input: {
  readonly name: string
  readonly specifier: string
  readonly depType: DependencyField
  readonly version: string | undefined
}): O.Option<ImporterDependencyInput> =>
  Str.isEmpty(input.name)
    ? O.none()
    : DependencySpecifier.FromString.decodeResult(input.specifier).pipe(
        Result.getSuccess,
        O.map((classified): ImporterDependencyInput => ({
          name: input.name,
          specifier: classified,
          depType: input.depType,
          ...recordedVersion(input.version)
        }))
      )

/**
 * A single importer entry's four dependency sections, keyed by field name.
 *
 * **Details**
 *
 * The value type `V` differs per format — pnpm records `{ specifier, version }`, bun and npm record a bare specifier
 * string — so the caller supplies a `read` that projects a section value to a specifier and (pnpm-only) a version.
 *
 * @category models
 */
export type ImporterSections<V> = Partial<R.ReadonlyRecord<DependencyField, R.ReadonlyRecord<string, V>>>

/**
 * Collect an importer's declared dependencies off the shared dependency-sections table.
 *
 * **Details**
 *
 * Iterates {@link DEP_TYPES} in order, projecting each section value with `read`; malformed rows are skipped without
 * throwing.
 *
 * @category converting
 */
export const importerDependencies: {
  /**
   * Data-last: the value projection first, for a pipe.
   *
   * **Example** (Collect dependencies in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { importerDependencies } from "./shared.ts"
   *
   * pipe({ dependencies: { react: "^18.0.0" } }, importerDependencies((specifier: string) => ({ specifier }))).length // => 1
   * ```
   */
  <V>(
    read: (value: V) => { readonly specifier: string; readonly version?: string }
  ): (entry: ImporterSections<V>) => ReadonlyArray<ImporterDependencyInput>
  /**
   * Data-first: the importer sections and value projection.
   *
   * **Example** (Collect a declared runtime dependency)
   *
   * ```ts
   * import { importerDependencies } from "./shared.ts"
   *
   * importerDependencies({ dependencies: { react: "^18.0.0" } }, (specifier) => ({ specifier })).length // => 1
   * ```
   */
  <V>(
    entry: ImporterSections<V>,
    read: (value: V) => { readonly specifier: string; readonly version?: string }
  ): ReadonlyArray<ImporterDependencyInput>
} = dual(
  2,
  <V>(
    entry: ImporterSections<V>,
    read: (value: V) => { readonly specifier: string; readonly version?: string }
  ): ReadonlyArray<ImporterDependencyInput> =>
    A.flatMap(DEP_TYPES, (field) => {
      const section = entry[field]
      if (P.isUndefined(section)) return []
      return A.flatMap(R.toEntries(section), ([name, value]) => {
        const { specifier, version } = read(value)
        return O.toArray(buildImporterDependency({ name, specifier, depType: field, version }))
      })
    })
)

/**
 * Normalized peer ranges and optional flags shared by all lockfile formats.
 *
 * **Example** (Validate normalized peer fields)
 *
 * ```ts
 * import { PeerDeclarations } from "./shared.ts"
 *
 * PeerDeclarations.is({ peerDependencies: {}, peerDependenciesMeta: {} }) // => true
 * ```
 *
 * @see {@link PeerDeclarations.Encoded} for the `peerDependencies` and `peerDependenciesMeta` fields
 * @category models
 */
export class PeerDeclarations extends S.Opaque<PeerDeclarations, { readonly brand: unique symbol }>()(
  S.Struct({
    peerDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description: "Declared peer dependencies keyed by package name."
      })
    ),
    peerDependenciesMeta: S.Record(S.String, peerMetaEntrySchema()).pipe(
      S.annotateKey({
        description: "Optionality metadata keyed by peer dependency name."
      })
    )
  }).pipe(
    $I.annotate("PeerDeclarations", {
      description: "Normalized peer ranges and optional flags shared by all lockfile formats."
    })
  )
) {
  /**
   * Decodes an encoded {@link PeerDeclarations} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PeerDeclarations)

  /**
   * Encodes a {@link PeerDeclarations} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PeerDeclarations)

  /**
   * Structural equivalence over two {@link PeerDeclarations} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PeerDeclarations)

  /**
   * Guards whether an unknown value is a {@link PeerDeclarations}.
   *
   * @category predicates
   */
  static readonly is = S.is(PeerDeclarations)
}

export declare namespace PeerDeclarations {
  /**
   * `PeerDeclarations` as it is encoded.
   *
   * @see {@link PeerDeclarations} for the schema that checks the `peerDependencies` and `peerDependenciesMeta` fields
   * @category models
   */
  export interface Encoded {
    readonly peerDependencies: R.ReadonlyRecord<string, string>
    readonly peerDependenciesMeta: R.ReadonlyRecord<string, { readonly optional: boolean }>
  }
}

const EMPTY_PEERS: PeerDeclarations.Encoded = { peerDependencies: {}, peerDependenciesMeta: {} }

const optionalFlags = (input: {
  readonly meta: R.ReadonlyRecord<string, { readonly optional?: boolean }> | undefined
  readonly optionalPeers: ReadonlyArray<string> | undefined
}): R.ReadonlyRecord<string, { readonly optional: boolean }> => {
  const entries = P.isUndefined(input.meta)
    ? []
    : R.collect(input.meta, (name, value) => [name, value?.optional === true] as const)
  const flags = MutableHashMap.fromIterable<string, boolean>(entries)
  if (P.isNotUndefined(input.optionalPeers)) {
    for (const name of input.optionalPeers) MutableHashMap.set(flags, name, true)
  }
  return R.fromIterableWith(flags, ([name, optional]) => [name, { optional }])
}

/**
 * Normalize one format's peer declarations into the unified pair.
 *
 * **Details**
 *
 * Collapses both optional-peer spellings — `peerDependenciesMeta` (pnpm, npm, yarn Berry) and bun's `optionalPeers`
 * array — into `{ optional: boolean }` per peer. Absence yields empty records, never `undefined`.
 *
 * **Gotchas**
 *
 * Data-first calls pass all three arguments, using `undefined` for absent optional peer names. Data-last calls pass
 * metadata and optional peer names before receiving the peer ranges.
 *
 * @category converting
 */
export const peerDeclarations: {
  /**
   * Data-last: metadata and optional peer names first, for a pipe.
   *
   * **Example** (Normalize peer declarations in a pipeline)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { peerDeclarations } from "./shared.ts"
   *
   * pipe({ react: "^18" }, peerDeclarations(undefined, ["react"])).peerDependenciesMeta.react?.optional // => true
   * ```
   */
  (
    meta: R.ReadonlyRecord<string, { readonly optional?: boolean }> | undefined,
    optionalPeers: ReadonlyArray<string> | undefined
  ): (peers: R.ReadonlyRecord<string, string> | undefined) => PeerDeclarations.Encoded
  /**
   * Data-first: peer ranges, metadata, and optional peer names.
   *
   * **Example** (Normalize peer declarations directly)
   *
   * ```ts
   * import { peerDeclarations } from "./shared.ts"
   *
   * peerDeclarations({ react: "^18" }, undefined, ["react"]).peerDependenciesMeta.react?.optional // => true
   * ```
   */
  (
    peers: R.ReadonlyRecord<string, string> | undefined,
    meta: R.ReadonlyRecord<string, { readonly optional?: boolean }> | undefined,
    optionalPeers: ReadonlyArray<string> | undefined
  ): PeerDeclarations.Encoded
} = dual(
  3,
  (
    peers: R.ReadonlyRecord<string, string> | undefined,
    meta: R.ReadonlyRecord<string, { readonly optional?: boolean }> | undefined,
    optionalPeers: ReadonlyArray<string> | undefined
  ): PeerDeclarations.Encoded =>
    P.isUndefined(peers) && P.isUndefined(meta) && P.isUndefined(optionalPeers)
      ? EMPTY_PEERS
      : {
          peerDependencies: P.isUndefined(peers) ? R.empty<string, string>() : R.fromEntries(R.toEntries(peers)),
          peerDependenciesMeta: optionalFlags({ meta, optionalPeers })
        }
)

/**
 * The minimum lockfile-format version each gated format is parsed at.
 *
 * **Example** (Inspect supported format floors)
 *
 * ```ts
 * import { MINIMUM_LOCKFILE_VERSION } from "./shared.ts"
 *
 * [MINIMUM_LOCKFILE_VERSION.pnpm, MINIMUM_LOCKFILE_VERSION.npm] // => [9, 3]
 * ```
 *
 * @category constants
 */
export const MINIMUM_LOCKFILE_VERSION = { pnpm: 9, npm: 3 } as const

const VersionMessage = S.fromJsonString(S.Union([S.String, S.Finite])).pipe(
  $I.annotate("VersionMessage", {
    description: "JSON scalar rendering of a recorded string or finite number."
  }),
  withStatics((schema) => ({
    encodeResult: S.encodeResult(schema)
  }))
)

/**
 * Fail typed when a lockfile predates the supported format version.
 *
 * **Details**
 *
 * Routed through {@link validationFailure} rather than {@link framingFailure}. The cause is a structured
 * `UnsupportedLockfileVersion` record so consumers can tell an outdated lockfile from a malformed one. A version that
 * is not a finite number fails the same way.
 *
 * @category programs
 */
export const requireLockfileVersion: {
  /**
   * Data-last: the recorded version first, for a pipe.
   *
   * **Example** (Gate a format in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { requireLockfileVersion } from "./shared.ts"
   *
   * Effect.runSync(pipe("pnpm", requireLockfileVersion(9))) // => undefined
   * ```
   */
  (raw: string | number): (format: keyof typeof MINIMUM_LOCKFILE_VERSION) => Effect.Effect<void, ParseFailure>
  /**
   * Data-first: the gated format and recorded version.
   *
   * **Example** (Accept the supported pnpm format)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { requireLockfileVersion } from "./shared.ts"
   *
   * Effect.runSync(requireLockfileVersion("pnpm", 9)) // => undefined
   * ```
   */
  (format: keyof typeof MINIMUM_LOCKFILE_VERSION, raw: string | number): Effect.Effect<void, ParseFailure>
} = dual(
  2,
  (format: keyof typeof MINIMUM_LOCKFILE_VERSION, raw: string | number): Effect.Effect<void, ParseFailure> => {
    const minimum = MINIMUM_LOCKFILE_VERSION[format]
    const parsed = P.isNumber(raw) ? raw : Number.parseFloat(raw)
    if (Number.isFinite(parsed) && parsed >= minimum) return Effect.void
    const encoded = VersionMessage.encodeResult(raw)
    const rendered = Result.isSuccess(encoded) ? encoded.success : "null"
    const cause = unsupportedLockfileVersion({
      format,
      lockfileVersion: raw,
      minimumSupported: minimum,
      message: `${format} lockfileVersion ${rendered} is not supported: @beep/lockfiles parses ${format} lockfileVersion ${minimum} and newer`
    })
    return Effect.fail(validationFailure(cause))
  }
)

class PnpmVersionProbe extends S.Opaque<PnpmVersionProbe, { readonly brand: unique symbol }>()(
  S.Struct({
    lockfileVersion: S.Union([S.String, S.Finite]).pipe(
      S.annotateKey({
        description:
          "Recorded format version, preserved verbatim; a non-finite number fails boundary validation before the gate."
      })
    )
  }).pipe(
    $I.annotate("PnpmVersionProbe", {
      description: "Version-only pnpm boundary read before decoding the supported importer-map shape."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(PnpmVersionProbe)
}

/**
 * Gate a located pnpm document (lockfile or env preamble) on its format version before the shape decode.
 *
 * **Details**
 *
 * Succeeds with the gated version as `String` of the recorded value.
 *
 * **Example** (Read a supported format version)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { gatePnpmVersion } from "./shared.ts"
 *
 * Effect.runSync(gatePnpmVersion({ lockfileVersion: 9 })) // => "9"
 * ```
 *
 * @category converting
 */
export const gatePnpmVersion = (document: unknown): Effect.Effect<string, ParseFailure> =>
  PnpmVersionProbe.decodeUnknownEffect(document).pipe(
    Effect.mapError(validationFailure),
    Effect.flatMap((probe) =>
      requireLockfileVersion("pnpm", probe.lockfileVersion).pipe(Effect.as(String(probe.lockfileVersion)))
    )
  )

/**
 * Syntax failure preserving the original engine throwable without transformation.
 *
 * **Example** (Validate a syntax failure record)
 *
 * ```ts
 * import { SyntaxFailure } from "./shared.ts"
 *
 * SyntaxFailure.is({ stage: "Syntax", cause: "invalid YAML" }) // => true
 * ```
 *
 * @see {@link SyntaxFailure.Encoded} for the `stage` and `cause` fields
 * @category models
 */
export class SyntaxFailure extends S.Opaque<SyntaxFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    stage: S.tag("Syntax").pipe(S.annotateKey({ description: "Parser stage at which this failure occurred." })),
    cause: S.Unknown.pipe(
      S.annotateKey({
        description: "Original engine throwable, retained without narrowing."
      })
    )
  }).pipe(
    $I.annotate("SyntaxFailure", {
      description: "Syntax failure preserving the original engine throwable without transformation."
    })
  )
) {
  /**
   * Decodes an encoded {@link SyntaxFailure} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(SyntaxFailure)

  /**
   * Encodes a {@link SyntaxFailure} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(SyntaxFailure)

  /**
   * Structural equivalence over two {@link SyntaxFailure} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(SyntaxFailure)

  /**
   * Guards whether an unknown value is a {@link SyntaxFailure}.
   *
   * @category predicates
   */
  static readonly is = S.is(SyntaxFailure)
}

export declare namespace SyntaxFailure {
  /**
   * `SyntaxFailure` as it is encoded.
   *
   * @see {@link SyntaxFailure} for the schema that checks the `stage` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly stage: "Syntax"
    readonly cause: unknown
  }
}

/**
 * Shape-validation failure preserving the schema or structured cause without transformation.
 *
 * **Example** (Validate a shape failure record)
 *
 * ```ts
 * import { ValidationFailure } from "./shared.ts"
 *
 * ValidationFailure.is({ stage: "Validation", cause: "invalid shape" }) // => true
 * ```
 *
 * @see {@link ValidationFailure.Encoded} for the `stage` and `cause` fields
 * @category models
 */
export class ValidationFailure extends S.Opaque<ValidationFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    stage: S.tag("Validation").pipe(S.annotateKey({ description: "Parser stage at which this failure occurred." })),
    cause: S.Unknown.pipe(
      S.annotateKey({
        description: "Structural validation cause, retained without narrowing."
      })
    )
  }).pipe(
    $I.annotate("ValidationFailure", {
      description: "Shape-validation failure preserving the schema or structured cause without transformation."
    })
  )
) {
  /**
   * Decodes an encoded {@link ValidationFailure} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ValidationFailure)

  /**
   * Encodes a {@link ValidationFailure} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ValidationFailure)

  /**
   * Structural equivalence over two {@link ValidationFailure} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(ValidationFailure)

  /**
   * Guards whether an unknown value is a {@link ValidationFailure}.
   *
   * @category predicates
   */
  static readonly is = S.is(ValidationFailure)
}

export declare namespace ValidationFailure {
  /**
   * `ValidationFailure` as it is encoded.
   *
   * @see {@link ValidationFailure} for the schema that checks the `stage` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly stage: "Validation"
    readonly cause: unknown
  }
}

/**
 * Syntax or validation failure preserving the original engine throwable without transformation.
 *
 * **Example** (Validate a syntax failure record)
 *
 * ```ts
 * import { ContentFailure } from "./shared.ts"
 *
 * ContentFailure.is({ stage: "Syntax", cause: "invalid YAML" }) // => true
 * ```
 *
 * @see {@link ContentFailure.Encoded} for the input alternatives `SyntaxFailure.Encoded` and `ValidationFailure.Encoded`
 * @category models
 */
export const ContentFailure = S.Union([SyntaxFailure, ValidationFailure]).pipe(
  S.toTaggedUnion("stage"),
  $I.annotate("ContentFailure", {
    description: "Syntax or validation failure preserving the original engine throwable without transformation."
  }),
  withStatics(lockfileStatics)
)

export type ContentFailure = typeof ContentFailure.Type

export declare namespace ContentFailure {
  /**
   * `ContentFailure` as it is encoded.
   *
   * @see {@link ContentFailure} for the schema that distinguishes the cases `SyntaxFailure.Encoded` and `ValidationFailure.Encoded`
   * @category models
   */
  export type Encoded = SyntaxFailure.Encoded | ValidationFailure.Encoded
}

/**
 * Synthetic document-framing failure with a reason and the parsed document count.
 *
 * **Example** (Validate a missing-document failure)
 *
 * ```ts
 * import { FramingFailure } from "./shared.ts"
 *
 * FramingFailure.is({ stage: "Framing", reason: "NoLockfileDocument", documents: 0 }) // => true
 * ```
 *
 * @see {@link FramingFailure.Encoded} for fields such as `stage` and `reason`
 * @category models
 */
export class FramingFailure extends S.Opaque<FramingFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    stage: S.tag("Framing").pipe(S.annotateKey({ description: "Parser stage at which this failure occurred." })),
    reason: FramingReason.pipe(
      S.annotateKey({
        description: "Reason a lockfile document could not be uniquely located."
      })
    ),
    documents: S.Finite.pipe(S.annotateKey({ description: "Number of parsed documents in the YAML stream." }))
  }).pipe(
    $I.annotate("FramingFailure", {
      description: "Synthetic document-framing failure with a reason and the parsed document count."
    })
  )
) {
  /**
   * Decodes an encoded {@link FramingFailure} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(FramingFailure)

  /**
   * Encodes a {@link FramingFailure} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(FramingFailure)

  /**
   * Structural equivalence over two {@link FramingFailure} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(FramingFailure)

  /**
   * Guards whether an unknown value is a {@link FramingFailure}.
   *
   * @category predicates
   */
  static readonly is = S.is(FramingFailure)
}

export declare namespace FramingFailure {
  /**
   * `FramingFailure` as it is encoded.
   *
   * @see {@link FramingFailure} for the schema that checks fields such as `stage` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly stage: "Framing"
    readonly reason: FramingReason.Encoded
    readonly documents: number
  }
}

/**
 * Parser failure discriminated by syntax, validation or framing stage.
 *
 * **Example** (Recognize a parser failure by stage)
 *
 * ```ts
 * import { ParseFailure } from "./shared.ts"
 *
 * ParseFailure.is({ stage: "Validation", cause: "invalid shape" }) // => true
 * ```
 *
 * @see {@link ParseFailure.Encoded} for the input alternatives including `SyntaxFailure.Encoded` and `ValidationFailure.Encoded`
 * @category models
 */
export const ParseFailure = S.Union([SyntaxFailure, ValidationFailure, FramingFailure]).pipe(
  S.toTaggedUnion("stage"),
  $I.annotate("ParseFailure", {
    description: "Parser failure discriminated by syntax, validation or framing stage."
  }),
  withStatics(lockfileStatics)
)

export type ParseFailure = typeof ParseFailure.Type

export declare namespace ParseFailure {
  /**
   * `ParseFailure` as it is encoded.
   *
   * @see {@link ParseFailure} for the schema that distinguishes the cases including `SyntaxFailure.Encoded` and `ValidationFailure.Encoded`
   * @category models
   */
  export type Encoded = SyntaxFailure.Encoded | ValidationFailure.Encoded | FramingFailure.Encoded
}

/**
 * Preserves a syntax parser cause in the shared failure channel.
 *
 * **Example** (Wrap a syntax cause)
 *
 * ```ts
 * import { syntaxFailure } from "./shared.ts"
 *
 * syntaxFailure("invalid YAML").stage // => "Syntax"
 * ```
 *
 * @category constructors
 */
export const syntaxFailure = (cause: unknown): ParseFailure => SyntaxFailure.make({ cause })

/**
 * Preserves a shape-validation cause in the shared failure channel.
 *
 * **Example** (Wrap a shape validation cause)
 *
 * ```ts
 * import { validationFailure } from "./shared.ts"
 *
 * validationFailure("invalid shape").stage // => "Validation"
 * ```
 *
 * @category constructors
 */
export const validationFailure = (cause: unknown): ParseFailure => ValidationFailure.make({ cause })

/**
 * Records why a parsed stream has no uniquely locatable lockfile document.
 *
 * @category constructors
 */
export const framingFailure: {
  /**
   * Data-last: the parsed document count first, for a pipe.
   *
   * **Example** (Build a framing failure in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { framingFailure } from "./shared.ts"
   *
   * pipe("UnexpectedDocuments" as const, framingFailure(2)).stage // => "Framing"
   * ```
   */
  (documents: number): (reason: FramingReason) => ParseFailure
  /**
   * Data-first: the framing reason and parsed document count.
   *
   * **Example** (Report an unexpected document count)
   *
   * ```ts
   * import { framingFailure } from "./shared.ts"
   *
   * framingFailure("UnexpectedDocuments", 2).stage // => "Framing"
   * ```
   */
  (reason: FramingReason, documents: number): ParseFailure
} = dual(2, (reason: FramingReason, documents: number): ParseFailure => FramingFailure.make({ reason, documents }))

/**
 * Plain field bundle normalized by a format parser before constructing the public Lockfile.
 *
 * **Example** (Validate an empty normalized field bundle)
 *
 * ```ts
 * import { LockfileFields } from "./shared.ts"
 *
 * LockfileFields.is({ lockfileVersion: "9", packages: [], workspaceDependencies: [], importers: [] }) // => true
 * ```
 *
 * @see {@link LockfileFields.Encoded} for fields such as `lockfileVersion` and `packages`
 * @category models
 */
export class LockfileFields extends S.Opaque<LockfileFields, { readonly brand: unique symbol }>()(
  S.Struct({
    lockfileVersion: S.String.pipe(
      S.annotateKey({
        description: "Recorded format version, preserved verbatim before gating or string conversion."
      })
    ),
    packages: S.Array(ResolvedPackage).pipe(
      S.annotateKey({ description: "Resolved package entries in lockfile traversal order." })
    ),
    workspaceDependencies: S.Array(WorkspaceDependency).pipe(
      S.annotateKey({
        description: "Inter-workspace dependency edges in workspace and dependency-section traversal order."
      })
    ),
    importers: S.Array(LockfileImporter).pipe(
      S.annotateKey({ description: "Workspace importer entries recorded by the lockfile." })
    ),
    extension: S.optionalKey(LockfileExtension).pipe(
      S.annotateKey({ description: "Optional format-specific extension fields." })
    )
  }).pipe(
    $I.annotate("LockfileFields", {
      description: "Plain field bundle normalized by a format parser before constructing the public Lockfile."
    })
  )
) {
  /**
   * Decodes an encoded {@link LockfileFields} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(LockfileFields)

  /**
   * Encodes a {@link LockfileFields} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LockfileFields)

  /**
   * Structural equivalence over two {@link LockfileFields} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LockfileFields)

  /**
   * Guards whether an unknown value is a {@link LockfileFields}.
   *
   * @category predicates
   */
  static readonly is = S.is(LockfileFields)
}

export declare namespace LockfileFields {
  /**
   * `LockfileFields` as it is encoded.
   *
   * @see {@link LockfileFields} for the schema that checks fields such as `lockfileVersion` and `packages`
   * @category models
   */
  export interface Encoded {
    readonly lockfileVersion: string
    readonly packages: ReadonlyArray<ResolvedPackage.Encoded>
    readonly workspaceDependencies: ReadonlyArray<WorkspaceDependency.Encoded>
    readonly importers: ReadonlyArray<LockfileImporter.Encoded>
    readonly extension?: LockfileExtension.Encoded
  }
}

/**
 * Optional dependency sections of a workspace entry shared across the four formats.
 *
 * **Example** (Validate optional dependency sections)
 *
 * ```ts
 * import { WorkspaceEntry } from "./shared.ts"
 *
 * WorkspaceEntry.is({ dependencies: { react: "^18" } }) // => true
 * ```
 *
 * @see {@link WorkspaceEntry.Encoded} for fields such as `dependencies` and `devDependencies`
 * @category models
 */
export class WorkspaceEntry extends S.Opaque<WorkspaceEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Declared runtime dependencies keyed by package name."
      })
    ),
    devDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Declared development dependencies keyed by package name."
      })
    ),
    peerDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Declared peer dependencies keyed by package name."
      })
    ),
    optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({
        description: "Declared optional dependencies keyed by package name."
      })
    )
  }).pipe(
    $I.annotate("WorkspaceEntry", {
      description: "Optional dependency sections of a workspace entry shared across the four formats."
    })
  )
) {
  /**
   * Decodes an encoded {@link WorkspaceEntry} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(WorkspaceEntry)

  /**
   * Encodes a {@link WorkspaceEntry} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(WorkspaceEntry)

  /**
   * Structural equivalence over two {@link WorkspaceEntry} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(WorkspaceEntry)

  /**
   * Guards whether an unknown value is a {@link WorkspaceEntry}.
   *
   * @category predicates
   */
  static readonly is = S.is(WorkspaceEntry)
}

export declare namespace WorkspaceEntry {
  /**
   * `WorkspaceEntry` as it is encoded.
   *
   * @see {@link WorkspaceEntry} for the schema that checks fields such as `dependencies` and `devDependencies`
   * @category models
   */
  export interface Encoded {
    readonly dependencies?: R.ReadonlyRecord<string, string>
    readonly devDependencies?: R.ReadonlyRecord<string, string>
    readonly peerDependencies?: R.ReadonlyRecord<string, string>
    readonly optionalDependencies?: R.ReadonlyRecord<string, string>
  }
}

const LOCAL_PROTOCOLS = ["workspace:", "link:", "file:"] as const

/**
 * Whether the specifier is a workspace, link or file reference (`"workspace:*"`, `"link:"`, `"file:"`).
 *
 * **Example** (Recognize local dependency protocols)
 *
 * ```ts
 * import { isWorkspaceSpecifier } from "./shared.ts"
 *
 * isWorkspaceSpecifier("workspace:*") // => true
 * ```
 *
 * @category predicates
 */
export const isWorkspaceSpecifier = (specifier: string): boolean =>
  A.some(LOCAL_PROTOCOLS, (protocol) => Str.startsWith(protocol)(specifier))

/**
 * Extract inter-workspace dependency edges for every workspace entry and dependency section whose target is a
 * workspace.
 *
 * **Details**
 *
 * Edges retain workspace-entry, dependency-section and dependency-map traversal order.
 *
 * @category converting
 */
export const extractWorkspaceDeps: {
  /**
   * Data-first: workspace entries and known workspace names.
   *
   * **Example** (Extract an inter-workspace edge)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import { extractWorkspaceDeps } from "./shared.ts"
   *
   * const workspaces = MutableHashMap.fromIterable([["app", { dependencies: { lib: "workspace:*" } }]])
   * extractWorkspaceDeps(workspaces, HashSet.fromIterable(["app", "lib"])).length // => 1
   * ```
   */
  (
    workspaces: MutableHashMap.MutableHashMap<string, WorkspaceEntry.Encoded>,
    workspaceNames: HashSet.HashSet<string>
  ): ReadonlyArray<WorkspaceDependency>
  /**
   * Data-last: known workspace names first, for a pipe.
   *
   * **Example** (Extract edges in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import { extractWorkspaceDeps } from "./shared.ts"
   *
   * const workspaces = MutableHashMap.fromIterable([["app", { dependencies: { lib: "workspace:*" } }]])
   * pipe(workspaces, extractWorkspaceDeps(HashSet.fromIterable(["app", "lib"]))).length // => 1
   * ```
   */
  (
    workspaceNames: HashSet.HashSet<string>
  ): (workspaces: MutableHashMap.MutableHashMap<string, WorkspaceEntry.Encoded>) => ReadonlyArray<WorkspaceDependency>
} = dual(
  2,
  (
    workspaces: MutableHashMap.MutableHashMap<string, WorkspaceEntry.Encoded>,
    workspaceNames: HashSet.HashSet<string>
  ): ReadonlyArray<WorkspaceDependency> =>
    A.flatMap(A.fromIterable(workspaces), ([from, entry]) =>
      A.flatMap(DEP_TYPES, (depType) => {
        const section = entry[depType]
        if (P.isUndefined(section)) return []
        return A.flatMap(R.toEntries(section), ([name, constraint]) =>
          HashSet.has(workspaceNames, name) ? [WorkspaceDependency.make({ from, to: name, depType, constraint })] : []
        )
      })
    )
)

/**
 * One lockfile dependency section: dependency name to recorded string.
 *
 * @category models
 */
export type DependencyMap = R.ReadonlyRecord<string, string>

const addSectionNames = (input: {
  readonly names: MutableHashSet.MutableHashSet<string>
  readonly section: DependencyMap
}): void => {
  for (const name of R.keys(input.section)) {
    if (Str.isNonEmpty(name)) MutableHashSet.add(input.names, name)
  }
}

/**
 * The non-empty dependency names recorded across `sections`, in section and key order, each once.
 *
 * **Example** (Collect edge names across sections)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { sectionNames } from "./shared.ts"
 *
 * A.fromIterable(sectionNames([{ a: "1", "": "2" }, undefined, { a: "3", b: "4" }])) // => ["a", "b"]
 * ```
 *
 * @category getters
 */
export const sectionNames = (
  sections: ReadonlyArray<DependencyMap | undefined>
): MutableHashSet.MutableHashSet<string> => {
  const names = MutableHashSet.empty<string>()
  for (const section of sections) {
    if (P.isNotUndefined(section)) addSectionNames({ names, section })
  }
  return names
}

/**
 * Resolve each name to the first instance id the lockfile actually records, composing one candidate per prefix in
 * order.
 *
 * **Details**
 *
 * A name with no recorded candidate is omitted, never guessed. Map-backed until the last step so `__proto__` keys
 * neither pollute nor drop.
 *
 * @category converting
 */
export const resolveByCandidates: {
  /**
   * Data-first: dependency names, candidate prefixes, candidate composer, and known instance ids.
   *
   * **Example** (Take the deepest recorded candidate)
   *
   * ```ts
   * import * as MutableHashSet from "effect/MutableHashSet"
   * import * as Str from "effect/String"
   * import { resolveByCandidates } from "./shared.ts"
   *
   * const known = MutableHashSet.fromIterable(["a/x", "x"])
   * const compose = (prefix: string, name: string) => (Str.isEmpty(prefix) ? name : `${prefix}/${name}`)
   * resolveByCandidates(["x", "y"], ["a", ""], compose, known) // => { x: "a/x" }
   * ```
   */
  (
    names: Iterable<string>,
    prefixes: ReadonlyArray<string>,
    compose: (prefix: string, name: string) => string,
    known: MutableHashSet.MutableHashSet<string>
  ): Record<string, string>
  /**
   * Data-last: candidate prefixes, composer, and known instance ids first, for a pipe.
   *
   * **Example** (Resolve candidate names in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as MutableHashSet from "effect/MutableHashSet"
   * import * as Str from "effect/String"
   * import { resolveByCandidates } from "./shared.ts"
   *
   * const known = MutableHashSet.fromIterable(["a/x", "x"])
   * const compose = (prefix: string, name: string) => (Str.isEmpty(prefix) ? name : `${prefix}/${name}`)
   * pipe(["x", "y"], resolveByCandidates(["a", ""], compose, known)) // => { x: "a/x" }
   * ```
   */
  (
    prefixes: ReadonlyArray<string>,
    compose: (prefix: string, name: string) => string,
    known: MutableHashSet.MutableHashSet<string>
  ): (names: Iterable<string>) => Record<string, string>
} = dual(
  4,
  (
    names: Iterable<string>,
    prefixes: ReadonlyArray<string>,
    compose: (prefix: string, name: string) => string,
    known: MutableHashSet.MutableHashSet<string>
  ): Record<string, string> => {
    const edges = MutableHashMap.empty<string, string>()
    for (const name of names) {
      for (const prefix of prefixes) {
        const candidate = compose(prefix, name)
        if (MutableHashSet.has(known, candidate)) {
          MutableHashMap.set(edges, name, candidate)
          break
        }
      }
    }
    return R.fromEntries(edges)
  }
)

/**
 * Every proper prefix of a slash-separated path that ends just before one of its slashes, shortest first.
 *
 * **Example** (List a path's ancestors)
 *
 * ```ts
 * import { slashPrefixes } from "./shared.ts"
 *
 * slashPrefixes("@acme/lib/react") // => ["@acme", "@acme/lib"]
 * ```
 *
 * @category converting
 */
export const slashPrefixes = (path: string): ReadonlyArray<string> => {
  const segments = Str.split("/")(path)
  const prefixes: Array<string> = []
  let prefix = A.headNonEmpty(segments)
  for (const segment of A.tailNonEmpty(segments)) {
    prefixes.push(prefix)
    prefix = `${prefix}/${segment}`
  }
  return prefixes
}

/**
 * The workspace entry a dependency-section bundle contributes: each of the four sections that is present, the rest
 * omitted.
 *
 * **Example** (Keep only the recorded sections)
 *
 * ```ts
 * import { workspaceEntryOf } from "./shared.ts"
 *
 * workspaceEntryOf({ dependencies: { lib: "workspace:*" } }) // => { dependencies: { lib: "workspace:*" } }
 * ```
 *
 * @category converting
 */
export const workspaceEntryOf = (sections: WorkspaceEntry.Encoded): WorkspaceEntry.Encoded =>
  O.getSomesStruct({
    dependencies: O.fromUndefinedOr(sections.dependencies),
    devDependencies: O.fromUndefinedOr(sections.devDependencies),
    peerDependencies: O.fromUndefinedOr(sections.peerDependencies),
    optionalDependencies: O.fromUndefinedOr(sections.optionalDependencies)
  })

/**
 * Resolved instance ids by dependency name and the sorted names of edges that could not be resolved.
 *
 * **Example** (Validate split edges)
 *
 * ```ts
 * import { ResolvedEdges } from "./shared.ts"
 *
 * ResolvedEdges.is({ resolved: { react: "react@18.3.1" }, unresolvedEdges: [] }) // => true
 * ```
 *
 * @see {@link ResolvedEdges.Encoded} for the `resolved` and `unresolvedEdges` fields
 * @category models
 */
export class ResolvedEdges extends S.Opaque<ResolvedEdges, { readonly brand: unique symbol }>()(
  S.Struct({
    resolved: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description: "Resolved instance ids keyed by dependency name."
      })
    ),
    unresolvedEdges: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Unresolved dependency names in ascending UTF-16 order."
      })
    )
  }).pipe(
    $I.annotate("ResolvedEdges", {
      description: "Resolved instance ids by dependency name and the sorted names of edges that could not be resolved."
    })
  )
) {
  /**
   * Decodes an encoded {@link ResolvedEdges} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ResolvedEdges)

  /**
   * Encodes a {@link ResolvedEdges} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ResolvedEdges)

  /**
   * Structural equivalence over two {@link ResolvedEdges} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(ResolvedEdges)

  /**
   * Guards whether an unknown value is a {@link ResolvedEdges}.
   *
   * @category predicates
   */
  static readonly is = S.is(ResolvedEdges)
}

export declare namespace ResolvedEdges {
  /**
   * `ResolvedEdges` as it is encoded.
   *
   * @see {@link ResolvedEdges} for the schema that checks the `resolved` and `unresolvedEdges` fields
   * @category models
   */
  export interface Encoded {
    readonly resolved: R.ReadonlyRecord<string, string>
    readonly unresolvedEdges: ReadonlyArray<string>
  }
}

/**
 * Split per-edge resolutions into {@link ResolvedEdges}: a named edge lands in `resolved` (a later section's answer for
 * the same name wins), an unnamed one in the sorted, de-duplicated `unresolvedEdges`.
 *
 * **Example** (Partition two recorded edges)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { partitionEdges } from "./shared.ts"
 *
 * partitionEdges([["a", O.some("a@1")], ["b", O.none()]]).unresolvedEdges // => ["b"]
 * ```
 *
 * @category converting
 */
export const partitionEdges = (
  resolutions: ReadonlyArray<readonly [string, O.Option<string>]>
): ResolvedEdges.Encoded => {
  const edges = MutableHashMap.empty<string, string>()
  const unnameable = MutableHashSet.empty<string>()
  for (const [name, target] of resolutions) {
    if (Str.isEmpty(name)) continue
    if (O.isSome(target)) MutableHashMap.set(edges, name, target.value)
    else MutableHashSet.add(unnameable, name)
  }
  return { resolved: R.fromEntries(edges), unresolvedEdges: A.sort(unnameable, Order.String) }
}

/**
 * A permissive package resolution carrying its optional recorded integrity.
 *
 * **Example** (Validate a resolution record)
 *
 * ```ts
 * import { PackageResolution } from "./shared.ts"
 *
 * PackageResolution.is({ integrity: "sha512-AAAA" }) // => true
 * ```
 *
 * @see {@link PackageResolution.Encoded} for the `integrity` field
 * @category models
 */
export class PackageResolution extends S.Opaque<PackageResolution, { readonly brand: unique symbol }>()(
  S.Struct({
    integrity: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Recorded subresource integrity hash." }))
  }).pipe(
    $I.annotate("PackageResolution", {
      description: "A permissive package resolution carrying its optional recorded integrity."
    })
  )
) {
  /**
   * Decodes an encoded {@link PackageResolution} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(PackageResolution)

  /**
   * Encodes a {@link PackageResolution} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(PackageResolution)

  /**
   * Structural equivalence over two {@link PackageResolution} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PackageResolution)

  /**
   * Guards whether an unknown value is a {@link PackageResolution}.
   *
   * @category predicates
   */
  static readonly is = S.is(PackageResolution)
}

export declare namespace PackageResolution {
  /**
   * `PackageResolution` as it is encoded.
   *
   * @see {@link PackageResolution} for the schema that checks the `integrity` field
   * @category models
   */
  export interface Encoded {
    readonly integrity?: string
  }
}
