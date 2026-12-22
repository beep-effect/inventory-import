/**
 * Tolerant manifest domain model and resolution of `catalog:` and `workspace:` specifiers over resolver services.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as O from "@beep/utils/Option"

import type { CatalogAssemblyError } from "./CatalogAssemblyError.errors.ts"
import { CatalogResolver } from "./CatalogResolver.ts"
import { DependencyField } from "./DependencySection.ts"
import { DependencySpecifier } from "./DependencySpecifier.ts"
import type { DependencyResolutionError } from "./WorkspaceResolver.ts"
import { WorkspaceResolver } from "./WorkspaceResolver.ts"
import { $I } from "./internal/identity.ts"

/**
 * Indicates that an unknown value could not be decoded into a Manifest.
 *
 * **Example** (Construct a manifest decode error)
 *
 * ```ts
 * import { ManifestDecodeError } from "@beep/npm-spec/Manifest"
 *
 * void ManifestDecodeError.make({ cause: new Error("Invalid dependencies") }).message
 * ```
 *
 * @see {@link ManifestDecodeError.Encoded} for the `_tag` and `cause` fields
 * @see {@link Manifest} for the fields the decoder validates
 * @category errors
 */
export class ManifestDecodeError extends S.TaggedError<ManifestDecodeError, { readonly brand: unique symbol }>(
  $I.id("ManifestDecodeError")
)(
  "ManifestDecodeError",
  {
    /** The underlying `SchemaError`, preserved structurally rather than stringified. */
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({
        description: "The underlying `SchemaError`, preserved structurally rather than stringified."
      })
    )
  },
  {
    description: "Indicates that an unknown value could not be decoded into a Manifest."
  }
) {
  /**
   * Encodes a {@link ManifestDecodeError} into its wire form in `Effect`.
   *
   * **Example** (Encode a manifest decode error)
   *
   * ```ts
   * import { ManifestDecodeError } from "@beep/npm-spec/Manifest"
   *
   * void ManifestDecodeError.encodeEffect(ManifestDecodeError.make({ cause: "bad" }))
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ManifestDecodeError)

  /**
   * Summarizes the decode failure in one line.
   *
   * **Example** (Read a decode failure message)
   *
   * ```ts
   * import { ManifestDecodeError } from "@beep/npm-spec/Manifest"
   *
   * void ManifestDecodeError.make({ cause: new Error("Invalid manifest") }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return "Failed to decode manifest"
  }
}

export declare namespace ManifestDecodeError {
  /**
   * `ManifestDecodeError` as it is encoded.
   *
   * @see {@link ManifestDecodeError} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ManifestDecodeError"
    readonly cause: S.Json
  }
}

/**
 * Raised when a `catalog:` or `workspace:` specifier in a manifest resolves to nothing.
 *
 * **Example** (Describe a missing catalog entry)
 *
 * ```ts
 * import { UnresolvedDependencyError } from "@beep/npm-spec/Manifest"
 *
 * void UnresolvedDependencyError.make({
 *   field: "dependencies",
 *   dependency: "effect",
 *   specifier: "catalog:",
 *   reason: "CatalogEntryMissing"
 * }).message
 * ```
 *
 * @see {@link UnresolvedDependencyError.Encoded} for fields such as `_tag` and `field`
 * @category errors
 */
export class UnresolvedDependencyError extends S.TaggedError<
  UnresolvedDependencyError,
  { readonly brand: unique symbol }
>($I.id("UnresolvedDependencyError"))(
  "UnresolvedDependencyError",
  {
    /** The manifest field the dependency is declared under. */
    field: DependencyField.pipe(
      S.annotateKey({
        description: "The manifest field the dependency is declared under."
      })
    ),
    /** The dependency's package name. */
    dependency: S.String.pipe(S.annotateKey({ description: "The dependency's package name." })),
    /** The raw specifier that resolved to nothing. */
    specifier: S.String.pipe(
      S.annotateKey({
        description: "The raw specifier that resolved to nothing."
      })
    ),
    /** Why resolution came back empty. */
    reason: S.Literals(["CatalogEntryMissing", "WorkspacePackageMissing"]).pipe(
      S.annotateKey({ description: "Why resolution came back empty." })
    )
  },
  {
    description: "Raised when a `catalog:` or `workspace:` specifier in a manifest resolves to nothing."
  }
) {
  /**
   * Renders the missing entry into a one-line message.
   *
   * **Example** (Read a missing workspace message)
   *
   * ```ts
   * import { UnresolvedDependencyError } from "@beep/npm-spec/Manifest"
   *
   * void UnresolvedDependencyError.make({
   *   field: "dependencies",
   *   dependency: "core",
   *   specifier: "workspace:*",
   *   reason: "WorkspacePackageMissing"
   * }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return this.reason === "CatalogEntryMissing"
      ? `No catalog entry for "${this.dependency}" (declared as "${this.specifier}" in ${this.field})`
      : `No workspace package named "${this.dependency}" (declared as "${this.specifier}" in ${this.field})`
  }
}

export declare namespace UnresolvedDependencyError {
  /**
   * `UnresolvedDependencyError` as it is encoded.
   *
   * @see {@link UnresolvedDependencyError} for the schema that checks fields such as `_tag` and `field`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnresolvedDependencyError"
    readonly field: DependencyField.Encoded
    readonly dependency: string
    readonly specifier: string
    readonly reason: "CatalogEntryMissing" | "WorkspacePackageMissing"
  }
}

const RawManifest = S.Record(S.String, S.Unknown)

const DEPENDENCY_FIELDS_PARTITIONED_OUT_OF_REST = HashSet.fromIterable<string>(DependencyField.literals)

type ManifestWireObject = { readonly [k: string]: unknown }

const makeOpenRecordWireCodec = (
  Class: S.Codec<Manifest, Record<string, unknown> & { readonly rest?: Record<string, unknown> }>
): S.Codec<Manifest, ManifestWireObject> =>
  RawManifest.pipe(
    S.decodeTo(
      Class,
      SchemaTransformation.transform<
        Record<string, unknown> & { readonly rest?: Record<string, unknown> },
        ManifestWireObject
      >({
        decode: (raw: ManifestWireObject) => {
          const [known, rest] = R.partition(raw, (value, key) =>
            HashSet.has(DEPENDENCY_FIELDS_PARTITIONED_OUT_OF_REST, key) ? Result.succeed(value) : Result.fail(value)
          )
          return { ...known, rest }
        },
        encode: (encoded: Record<string, unknown> & { readonly rest?: Record<string, unknown> }) => {
          const { rest, ...known } = encoded
          return P.isUndefined(rest) ? { ...known } : { ...rest, ...known }
        }
      })
    )
  )

/**
 * A tolerant manifest as a domain model: the four dependency fields typed as string-to-string records, everything else
 * preserved verbatim in `rest`.
 *
 * **Example** (Decode and round-trip a manifest)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { Manifest } from "@beep/npm-spec/Manifest"
 *
 * const program = Effect.gen(function* () {
 *   const manifest = yield* Manifest.decode({ name: "app", dependencies: { effect: "^4.0.0" } })
 *   return manifest.toRecord()
 * })
 * void program
 * ```
 *
 * @see {@link Manifest.Encoded} for fields such as `dependencies` and `devDependencies`
 * @category models
 */
export class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>($I.id("Manifest"))(
  {
    /** Production dependencies, when present. */
    dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Production dependencies, when present." })
    ),
    /** Development dependencies, when present. */
    devDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Development dependencies, when present." })
    ),
    /** Peer dependencies, when present. */
    peerDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Peer dependencies, when present." })
    ),
    /** Optional dependencies, when present. */
    optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
      S.annotateKey({ description: "Optional dependencies, when present." })
    ),
    /** Every non-dependency top-level field, preserved verbatim for round-trip fidelity. */
    rest: S.optionalKey(S.Record(S.String, S.Unknown)).pipe(
      S.annotateKey({
        description: "Every non-dependency top-level field, preserved verbatim for round-trip fidelity."
      })
    )
  },
  {
    description:
      "A tolerant manifest as a domain model: the four dependency fields typed as string-to-string records, everything else preserved verbatim in `rest`."
  }
) {
  /**
   * Guards whether an unknown value is a {@link Manifest}.
   *
   * **Example** (Guard a manifest instance)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * Manifest.is(Manifest.make({}))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(Manifest)

  /**
   * Structural equivalence over two {@link Manifest} values.
   *
   * **Example** (Compare two manifests)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * Manifest.equivalence(Manifest.make({}), Manifest.make({}))
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(Manifest)

  /**
   * The tolerant wire codec partitioning the four dependency fields into typed members and everything else into `rest`.
   *
   * **Example** (Partition non-dependency fields)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * Manifest.schema.decodeUnknownResult({ name: "app" })
   * ```
   *
   * @category converting
   */
  static readonly schema = makeOpenRecordWireCodec(Manifest).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      decodeUnknownResult: S.decodeUnknownResult(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownResult: S.encodeUnknownResult(schema)
    }))
  )

  /**
   * Decode an unknown value into a {@link Manifest}, mapping schema errors to {@link ManifestDecodeError}.
   *
   * **Example** (Decode production dependencies)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * void Manifest.decode({ dependencies: { effect: "^4.0.0" } })
   * ```
   *
   * @category converting
   */
  static readonly decode = Effect.fn("Manifest.decode")(function* (
    input: unknown
  ): Effect.fn.Return<Manifest, ManifestDecodeError> {
    return yield* Manifest.schema
      .decodeUnknownEffect(input)
      .pipe(Effect.catchTag("SchemaError", (cause) => ManifestDecodeError.make({ cause })))
  })

  /**
   * Whether any of the four dependency fields carries a `catalog:` or `workspace:` specifier.
   *
   * **Example** (Detect catalog references)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * Manifest.make({ dependencies: { effect: "catalog:" } }).needsResolution
   * ```
   *
   * @category predicates
   */
  get needsResolution(): boolean {
    return A.some(DependencyField.literals, (field) =>
      O.exists(O.fromUndefinedOr(this[field]), (section) =>
        R.some(
          section,
          (specifier) => DependencySpecifier.isCatalog(specifier) || DependencySpecifier.isWorkspace(specifier)
        )
      )
    )
  }

  /**
   * Resolve every `catalog:` and `workspace:` specifier through {@link CatalogResolver} and {@link WorkspaceResolver}.
   *
   * **Example** (Construct a manifest resolution effect)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * void Manifest.make({ dependencies: { effect: "catalog:" } }).resolve()
   * ```
   *
   * @category programs
   */
  resolve(): Effect.Effect<
    Manifest,
    CatalogAssemblyError | DependencyResolutionError | UnresolvedDependencyError,
    CatalogResolver | WorkspaceResolver
  > {
    return resolveManifest(this)
  }

  /**
   * Encode back to the wire shape with `rest` flattened to the top level.
   *
   * **Example** (Flatten preserved manifest fields)
   *
   * ```ts
   * import { Manifest } from "@beep/npm-spec/Manifest"
   *
   * Manifest.make({ rest: { name: "app" } }).toRecord()
   * ```
   *
   * @category converting
   */
  toRecord(): Record<string, unknown> {
    const out: Record<string, unknown> = P.isUndefined(this.rest) ? R.empty<string, unknown>() : { ...this.rest }
    for (const field of DependencyField.literals) {
      const section = this[field]
      if (!P.isUndefined(section)) R.assignProperty(out, field, section)
    }
    return out
  }
}

export declare namespace Manifest {
  /**
   * `Manifest` as it is encoded.
   *
   * @see {@link Manifest} for the schema that checks fields such as `dependencies` and `devDependencies`
   * @category models
   */
  export interface Encoded {
    readonly dependencies?: { readonly [x: string]: string }
    readonly devDependencies?: { readonly [x: string]: string }
    readonly peerDependencies?: { readonly [x: string]: string }
    readonly optionalDependencies?: { readonly [x: string]: string }
    readonly rest?: { readonly [x: string]: unknown }
  }
}

const resolveManifest = Effect.fn("Manifest.resolve")(function* (
  manifest: Manifest
): Effect.fn.Return<
  Manifest,
  CatalogAssemblyError | DependencyResolutionError | UnresolvedDependencyError,
  CatalogResolver | WorkspaceResolver
> {
  const catalogs = yield* CatalogResolver
  const workspaces = yield* WorkspaceResolver
  const resolvedFields: Array<readonly [DependencyField, Record<string, string>]> = []
  for (const field of DependencyField.literals) {
    const sectionOption = O.fromUndefinedOr(manifest[field])
    if (O.isNone(sectionOption)) continue
    const resolved = yield* Effect.forEach(
      R.toEntries(sectionOption.value),
      Effect.fnUntraced(function* ([dependency, specifier]): Effect.fn.Return<
        readonly [string, string],
        CatalogAssemblyError | DependencyResolutionError | UnresolvedDependencyError
      > {
        if (DependencySpecifier.isCatalog(specifier)) {
          const range = yield* catalogs.rangeOf(dependency, DependencySpecifier.catalogNameOf(specifier))
          if (O.isNone(range)) {
            return yield* UnresolvedDependencyError.make({
              field,
              dependency,
              specifier,
              reason: "CatalogEntryMissing"
            })
          }
          return [dependency, range.value] as const
        }
        if (DependencySpecifier.isWorkspace(specifier)) {
          const targetOption = DependencySpecifier.workspaceTargetOf(specifier)
          const target = O.isSome(targetOption) ? targetOption.value : dependency
          const version = yield* workspaces.versionOf(target)
          if (O.isNone(version)) {
            return yield* UnresolvedDependencyError.make({
              field,
              dependency: target,
              specifier,
              reason: "WorkspacePackageMissing"
            })
          }
          return [dependency, DependencySpecifier.resolveWorkspace(specifier, version.value)] as const
        }
        return [dependency, specifier] as const
      }),
      { concurrency: 1 }
    )
    resolvedFields.push([field, R.fromEntries(resolved)] as const)
  }
  return Manifest.make({
    ...R.fromEntries(resolvedFields),
    ...O.getSomesStruct({ rest: O.fromUndefinedOr(manifest.rest) })
  })
})
