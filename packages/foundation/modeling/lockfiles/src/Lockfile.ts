/**
 * The unified lockfile model the four formats normalize into, its pure `Lockfile.parse` entry point, and the typed
 * parse and framing failures.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { WorkspaceSpecifier } from "@beep/npm-spec/DependencySpecifier"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { FramingReason, LockfileFormat } from "./LockfileFormat.ts"
import { LockfileImporter } from "./LockfileImporter.schema.ts"
import { LockfileExtension } from "./PnpmExtension.schema.ts"
import { ResolvedPackage } from "./ResolvedPackage.schema.ts"
import { WorkspaceDependency } from "./WorkspaceDependency.schema.ts"
import { parseBun } from "./internal/bun.ts"
import { $I } from "./internal/identity.ts"
import { parseNpm } from "./internal/npm.ts"
import { parsePnpm, resolveImporterLink, resolveLinkTarget } from "./internal/pnpm.ts"
import type { LockfileFields } from "./internal/shared.ts"
import { ParseFailure } from "./internal/shared.ts"
import { parseYarn } from "./internal/yarn.ts"

const EMPTY_IMPORTERS: ReadonlyArray<LockfileImporter> = []
const EMPTY_PACKAGES: ReadonlyArray<ResolvedPackage> = []

const LockfileParseStage = LiteralKit(["Syntax", "Validation"]).pipe(
  $I.annotate("LockfileParseStage", {
    description:
      'Whether the text itself failed to parse (`"Syntax"`) or parsed but had the wrong shape (`"Validation"`).'
  })
)

/**
 * Failure of `Lockfile.parse`: the given content is not a valid lockfile of the requested format.
 *
 * **Details**
 *
 * - `format` — which format was being parsed.
 * - `stage` — `"Syntax"` when the text itself failed to parse (YAML, JSON, JSONC), `"Validation"` when the text parsed
 *   but did not have the format's expected shape.
 * - `cause` — the underlying jsonc, yaml, JSON, or Schema error, preserved structurally.
 *
 * Malformed input always exits through this typed failure, never as a defect. Parse takes content, not a path — the
 * caller that did the IO owns any path context.
 *
 * **Example** (Construct a syntax failure)
 *
 * ```ts
 * import { LockfileParseError } from "@beep/lockfiles/Lockfile"
 *
 * const error = LockfileParseError.make({ format: "npm", stage: "Syntax", cause: "invalid JSON" })
 * error.stage // => "Syntax"
 * ```
 *
 * @see {@link LockfileParseError.Encoded} for fields such as `_tag` and `format`
 * @see {@link Lockfile} for the parser that reports this error
 * @category errors
 */
export class LockfileParseError extends S.TaggedError<LockfileParseError, { readonly brand: unique symbol }>(
  $I.id("LockfileParseError")
)(
  "LockfileParseError",
  {
    format: LockfileFormat.pipe(S.annotateKey({ description: "The lockfile format that was being parsed." })),
    stage: LockfileParseStage.pipe(
      S.annotateKey({
        description:
          'Whether the text itself failed to parse (`"Syntax"`) or parsed but had the wrong shape (`"Validation"`).'
      })
    ),
    cause: S.Defect().pipe(
      S.annotateKey({
        description: "The underlying engine or schema failure, preserved structurally."
      })
    )
  },
  {
    description: "Failure of `Lockfile.parse`: the given content is not a valid lockfile of the requested format."
  }
) {
  /**
   * Decodes an encoded {@link LockfileParseError} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(LockfileParseError)

  /**
   * Encodes a {@link LockfileParseError} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LockfileParseError)

  /**
   * Structural equivalence over two {@link LockfileParseError} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LockfileParseError)

  /**
   * Guards whether an unknown value is a {@link LockfileParseError}.
   *
   * @category predicates
   */
  static readonly is = S.is(LockfileParseError)

  /**
   * Summarizes the failed parsing stage for display.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { LockfileParseError } from "@beep/lockfiles/Lockfile"
   *
   * const error = LockfileParseError.make({ format: "npm", stage: "Syntax", cause: "invalid JSON" })
   * error.message // => "Failed to parse npm lockfile: the content is not well-formed"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return LockfileParseStage.match(this.stage, {
      Syntax: () => `Failed to parse ${this.format} lockfile: the content is not well-formed`,
      Validation: () =>
        `Failed to parse ${this.format} lockfile: the content does not have the expected ${this.format} shape`
    })
  }
}

export declare namespace LockfileParseError {
  /**
   * `LockfileParseError` as it is encoded.
   *
   * @see {@link LockfileParseError} for the schema that checks fields such as `_tag` and `format`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LockfileParseError"
    readonly format: LockfileFormat.Encoded
    readonly stage: "Syntax" | "Validation"
    readonly cause: S.Json
  }
}

/**
 * Failure of `Lockfile.parse`: the content parsed as text, but no single lockfile document could be located in it.
 *
 * **Details**
 *
 * `pnpm-lock.yaml` is a YAML stream. pnpm writes an env preamble document ahead of the lockfile whenever the workspace
 * declares `configDependencies` or `devEngines.packageManager`, so the file holds two documents. The lockfile is the
 * last one.
 *
 * - `format` — which format was being parsed.
 * - `documents` — how many YAML documents the stream carried.
 * - `reason`:
 *   - `"NoLockfileDocument"` — the stream carries no lockfile document: empty content, or a pnpm stream whose lockfile
 *     position is empty unless the caller passes `configOnly`.
 *   - `"NoImporters"` — the located document declares no importers, so it describes no workspace.
 *   - `"UnexpectedDocuments"` — the stream carries more documents than the format's framing defines.
 *
 * **Example** (Construct a framing failure)
 *
 * ```ts
 * import { LockfileFramingError } from "@beep/lockfiles/Lockfile"
 *
 * const error = LockfileFramingError.make({ format: "pnpm", reason: "NoImporters", documents: 1 })
 * error.reason // => "NoImporters"
 * ```
 *
 * @see {@link LockfileFramingError.Encoded} for fields such as `_tag` and `format`
 * @see {@link FramingReason} for the conditions that prevent parsing
 * @see {@link Lockfile} for the parser that reports this error
 * @category errors
 */
export class LockfileFramingError extends S.TaggedError<LockfileFramingError, { readonly brand: unique symbol }>(
  $I.id("LockfileFramingError")
)(
  "LockfileFramingError",
  {
    format: LockfileFormat.pipe(S.annotateKey({ description: "The lockfile format that was being parsed." })),
    reason: FramingReason.pipe(
      S.annotateKey({
        description: "Which framing check failed."
      })
    ),
    documents: S.Int.pipe(S.annotateKey({ description: "How many YAML documents the stream carried." }))
  },
  {
    description:
      "Failure of `Lockfile.parse`: the content parsed as text, but no single lockfile document could be located in it."
  }
) {
  /**
   * Decodes an encoded {@link LockfileFramingError} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(LockfileFramingError)

  /**
   * Encodes a {@link LockfileFramingError} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(LockfileFramingError)

  /**
   * Structural equivalence over two {@link LockfileFramingError} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(LockfileFramingError)

  /**
   * Guards whether an unknown value is a {@link LockfileFramingError}.
   *
   * @category predicates
   */
  static readonly is = S.is(LockfileFramingError)

  /**
   * Summarizes the failed document-framing check for display.
   *
   * **Example** (Read the failure message)
   *
   * ```ts
   * import { LockfileFramingError } from "@beep/lockfiles/Lockfile"
   *
   * const error = LockfileFramingError.make({ format: "pnpm", reason: "NoImporters", documents: 1 })
   * error.message // => "Failed to parse pnpm lockfile: the lockfile document declares no importers, so it describes no workspace"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const detail = FramingReason.match(this.reason, {
      NoImporters: () => "the lockfile document declares no importers, so it describes no workspace",
      UnexpectedDocuments: () =>
        this.format === "pnpm"
          ? `expected at most two YAML documents (an env preamble and the lockfile) but the content carries ${this.documents}`
          : `expected a single YAML document but the content carries ${this.documents}`,
      NoLockfileDocument: () => `the content carries no lockfile document (${this.documents} YAML document(s) found)`
    })
    return `Failed to parse ${this.format} lockfile: ${detail}`
  }
}

export declare namespace LockfileFramingError {
  /**
   * `LockfileFramingError` as it is encoded.
   *
   * @see {@link LockfileFramingError} for the schema that checks fields such as `_tag` and `format`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LockfileFramingError"
    readonly format: LockfileFormat.Encoded
    readonly reason: FramingReason.Encoded
    readonly documents: number
  }
}

const materializeFailure: {
  (failure: ParseFailure): (format: LockfileFormat) => LockfileParseError | LockfileFramingError
  (format: LockfileFormat, failure: ParseFailure): LockfileParseError | LockfileFramingError
} = dual(2, (format: LockfileFormat, failure: ParseFailure): LockfileParseError | LockfileFramingError =>
  ParseFailure.match(failure, {
    Framing: ({ reason, documents }) => LockfileFramingError.make({ format, reason, documents }),
    Syntax: ({ stage, cause }) => LockfileParseError.make({ format, stage, cause }),
    Validation: ({ stage, cause }) => LockfileParseError.make({ format, stage, cause })
  })
)

const dispatch = (input: {
  readonly format: LockfileFormat
  readonly content: string
  readonly configOnly: boolean
}): Effect.Effect<LockfileFields, ParseFailure> =>
  LockfileFormat.match(input.format, {
    bun: () => parseBun(input.content),
    npm: () => parseNpm(input.content),
    pnpm: () => parsePnpm(input.content, input.configOnly),
    yarn: () => parseYarn(input.content)
  })

const nonEmptyNameFor = (input: {
  readonly names: HashMap.HashMap<string, string>
  readonly key: string
}): O.Option<string> => input.names.pipe(HashMap.get(input.key), O.filter(Str.isNonEmpty))

const publishDirEntriesOf = (extension: LockfileExtension | undefined): ReadonlyArray<readonly [string, string]> =>
  O.match(O.fromUndefinedOr(extension), {
    onNone: () => [],
    onSome: LockfileExtension.match({
      bun: () => [],
      pnpm: ({ publishDirTargets }) => (P.isUndefined(publishDirTargets) ? [] : R.toEntries(publishDirTargets))
    })
  })

/**
 * The unified lockfile model all four formats normalize into.
 *
 * **Details**
 *
 * - `format` — which lockfile format produced the data.
 * - `lockfileVersion` — the lockfile format version string.
 * - `packages` — every resolved package.
 * - `workspaceDependencies` — inter-workspace dependency edges.
 * - `importers` — each workspace importer's declared dependencies ({@link LockfileImporter}), keyed by importer path.
 *   Populated by the pnpm, bun and npm parsers; always empty for yarn, which records no importers.
 * - `extension` — format-specific residue (`PnpmExtension` or `BunExtension`) when the format records any.
 *
 * For pnpm, `Lockfile.parse` emits the importer-path-keyed model (workspace packages named by importer path, version
 * `"0.0.0"`); {@link Lockfile.withImporterNames} rewrites those names once the caller has read the workspace manifests.
 *
 * **Example** (Construct an empty normalized lockfile)
 *
 * ```ts
 * import { Lockfile } from "@beep/lockfiles/Lockfile"
 *
 * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
 * lockfile.format // => "npm"
 * ```
 *
 * @see {@link Lockfile.Encoded} for fields such as `format` and `lockfileVersion`
 * @category models
 */
export class Lockfile extends S.Class<Lockfile, { readonly brand: unique symbol }>($I.id("Lockfile"))(
  {
    format: LockfileFormat.pipe(
      S.annotateKey({
        description: "Lockfile format that produced the normalized data: bun, npm, pnpm or yarn Berry."
      })
    ),
    lockfileVersion: S.String.pipe(S.annotateKey({ description: "Format version recorded by the lockfile." })),
    packages: S.Array(ResolvedPackage).pipe(
      S.annotateKey({
        description:
          "Resolved package instances, including workspace packages and separate instances for different peer contexts."
      })
    ),
    workspaceDependencies: S.Array(WorkspaceDependency).pipe(
      S.annotateKey({
        description:
          "Directed dependency edges between workspace packages, carrying their declared constraints and dependency sections."
      })
    ),
    importers: S.Array(LockfileImporter).pipe(
      S.annotateKey({
        description:
          "Workspace importers and their declared dependencies, identified by root-relative path; empty for yarn."
      }),
      S.withDecodingDefaultKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed(EMPTY_IMPORTERS))
    ),
    extension: S.optionalKey(LockfileExtension).pipe(
      S.annotateKey({
        description: "Optional pnpm- or bun-specific metadata preserved alongside the normalized lockfile model."
      })
    )
  },
  {
    description: "The unified lockfile model all four formats normalize into."
  }
) {
  /**
   * Decodes an encoded {@link Lockfile} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(Lockfile)

  /**
   * Decodes an unknown value into a {@link Lockfile} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Lockfile)

  /**
   * Encodes a {@link Lockfile} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(Lockfile)

  /**
   * Structural equivalence over two {@link Lockfile} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(Lockfile)

  /**
   * Guards whether an unknown value is a {@link Lockfile}.
   *
   * @category predicates
   */
  static readonly is = S.is(Lockfile)

  readonly #nameIndex = MutableRef.make<
    O.Option<MutableHashMap.MutableHashMap<string, ReadonlyArray<ResolvedPackage>>>
  >(O.none())

  readonly #importerIndex = MutableRef.make<O.Option<MutableHashMap.MutableHashMap<string, LockfileImporter>>>(O.none())

  readonly #instanceIndex = MutableRef.make<O.Option<MutableHashMap.MutableHashMap<string, ResolvedPackage>>>(O.none())

  /**
   * Parse lockfile content of a known format into the unified model.
   *
   * **Details**
   *
   * `content` is the lockfile text (this package performs no IO). `options.format` selects the format to parse as.
   * `options.configOnly` asserts that the workspace has no root `package.json`, allowing a pnpm env preamble followed by
   * an empty main document to read as an empty lockfile versioned by the preamble; it is ignored for non-pnpm formats.
   *
   * @category converting
   */
  static readonly parse: {
    /**
     * Data-first: the lockfile text and parse options.
     *
     * **Example** (Parse npm lockfile text)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { Lockfile } from "@beep/lockfiles/Lockfile"
     *
     * const lockfile = Effect.runSync(Lockfile.parse('{"lockfileVersion":3,"packages":{}}', { format: "npm" }))
     * lockfile.lockfileVersion // => "3"
     * ```
     */
    (
      content: string,
      options: { readonly format: LockfileFormat; readonly configOnly?: boolean | undefined }
    ): Effect.Effect<Lockfile, LockfileParseError | LockfileFramingError>
    /**
     * Data-last: parse options first, for a pipe.
     *
     * **Example** (Parse npm lockfile text in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { Lockfile } from "@beep/lockfiles/Lockfile"
     *
     * const lockfile = Effect.runSync(pipe('{"lockfileVersion":3,"packages":{}}', Lockfile.parse({ format: "npm" })))
     * lockfile.lockfileVersion // => "3"
     * ```
     */
    (options: {
      readonly format: LockfileFormat
      readonly configOnly?: boolean | undefined
    }): (content: string) => Effect.Effect<Lockfile, LockfileParseError | LockfileFramingError>
  } = dual(
    2,
    Effect.fn("Lockfile.parse")(function* (
      content: string,
      options: { readonly format: LockfileFormat; readonly configOnly?: boolean | undefined }
    ): Effect.fn.Return<Lockfile, LockfileParseError | LockfileFramingError> {
      const fields = yield* dispatch({
        format: options.format,
        content,
        configOnly: options.configOnly === true
      }).pipe(Effect.mapError((failure) => materializeFailure(options.format, failure)))
      return Lockfile.make({
        format: options.format,
        lockfileVersion: fields.lockfileVersion,
        packages: fields.packages,
        workspaceDependencies: fields.workspaceDependencies,
        importers: fields.importers,
        ...O.getSomesStruct({ extension: O.fromUndefinedOr(fields.extension) })
      })
    })
  )

  /**
   * Rewrite pnpm importer-path names to real package names.
   *
   * **Details**
   *
   * Workspace packages whose `relativePath` appears in `names` are renamed, and dependency edge endpoints are rewritten
   * through the same map. Entries not in the map keep their path name, and versions are not touched. Importers pass
   * through untouched because they are keyed by importer path.
   *
   * **Example** (Name a pnpm workspace importer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as HashMap from "effect/HashMap"
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Effect.runSync(
   *   Lockfile.parse("lockfileVersion: '9.0'\nimporters:\n  packages/core: {}", { format: "pnpm" })
   * )
   * const named = lockfile.withImporterNames(HashMap.fromIterable([["packages/core", "@acme/core"]]))
   * named.workspacePackages[0]?.name // => "@acme/core"
   * ```
   *
   * @category combinators
   */
  withImporterNames(names: HashMap.HashMap<string, string>): Lockfile {
    const nameOf = (input: { readonly key: string; readonly fallback: string }): string => {
      const mapped = nonEmptyNameFor({ names, key: input.key })
      if (O.isSome(mapped)) return mapped.value
      return input.fallback
    }
    const packages = A.map(this.packages, (pkg) =>
      pkg.isWorkspace && P.isNotUndefined(pkg.relativePath)
        ? pkg.withName(nameOf({ key: pkg.relativePath, fallback: pkg.name }))
        : pkg
    )
    const workspaceDependencies = A.map(this.workspaceDependencies, (dep) =>
      dep.withEndpoints({
        from: nameOf({ key: dep.from, fallback: dep.from }),
        to: nameOf({ key: dep.to, fallback: dep.to })
      })
    )
    return Lockfile.make({
      format: this.format,
      lockfileVersion: this.lockfileVersion,
      packages,
      workspaceDependencies,
      importers: this.importers,
      ...O.getSomesStruct({ extension: O.fromUndefinedOr(this.extension) })
    })
  }

  /**
   * Every resolved package with the given name — one entry per resolved version, backed by a lazily built O(1) index.
   *
   * **Example** (Look up an absent package)
   *
   * ```ts
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
   * lockfile.packagesNamed("effect").length // => 0
   * ```
   *
   * @category getters
   */
  packagesNamed(name: string): ReadonlyArray<ResolvedPackage> {
    if (this.#nameIndex.pipe(MutableRef.get, O.isNone)) {
      const index = MutableHashMap.empty<string, ReadonlyArray<ResolvedPackage>>()
      for (const pkg of this.packages) {
        const bucket = MutableHashMap.get(index, pkg.name)
        MutableHashMap.set(index, pkg.name, O.isNone(bucket) ? [pkg] : A.append(bucket.value, pkg))
      }
      MutableRef.set(this.#nameIndex, O.some(index))
    }
    const found = this.#nameIndex.pipe(
      MutableRef.get,
      O.flatMap((index) => MutableHashMap.get(index, name))
    )
    if (O.isSome(found)) return found.value
    return EMPTY_PACKAGES
  }

  /**
   * The importer at the given path (`"."` for the workspace root), or `Option.none()` when absent.
   *
   * **Example** (Look up the root importer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Effect.runSync(Lockfile.parse('{"lockfileVersion":3,"packages":{"":{}}}', { format: "npm" }))
   * O.isSome(lockfile.importer(".")) // => true
   * ```
   *
   * @category getters
   */
  importer(path: string): O.Option<LockfileImporter> {
    if (this.#importerIndex.pipe(MutableRef.get, O.isNone)) {
      const index = MutableHashMap.empty<string, LockfileImporter>()
      for (const imp of this.importers) MutableHashMap.set(index, imp.path, imp)
      MutableRef.set(this.#importerIndex, O.some(index))
    }
    return this.#importerIndex.pipe(
      MutableRef.get,
      O.flatMap((index) => MutableHashMap.get(index, path))
    )
  }

  /**
   * The resolved package with the given instance id, or `Option.none()` when absent.
   *
   * **Example** (Look up an absent package instance)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
   * O.isNone(lockfile.packageByInstanceId("missing")) // => true
   * ```
   *
   * @category getters
   */
  packageByInstanceId(instanceId: string): O.Option<ResolvedPackage> {
    if (this.#instanceIndex.pipe(MutableRef.get, O.isNone)) {
      const firstByInstanceId = MutableHashMap.empty<string, ResolvedPackage>()
      for (const pkg of this.packages) {
        if (!MutableHashMap.has(firstByInstanceId, pkg.instanceId)) {
          MutableHashMap.set(firstByInstanceId, pkg.instanceId, pkg)
        }
      }
      MutableRef.set(this.#instanceIndex, O.some(firstByInstanceId))
    }
    return this.#instanceIndex.pipe(
      MutableRef.get,
      O.flatMap((index) => MutableHashMap.get(index, instanceId))
    )
  }

  /**
   * The instance the workspace root resolves `name` to, or `Option.none()` when the lockfile records none.
   *
   * **Details**
   *
   * - bun keys a root install by its bare install name.
   * - npm keys it under `node_modules` by package name.
   * - pnpm records it on the `"."` root importer, resolving `link:` targets through workspace instance ids, declared
   *   publish directories, and `workspace:`-specifier ownership, and registry/aliased versions through snapshot ids.
   * - yarn Berry records no importers, so it always answers `Option.none()`.
   *
   * **Example** (Read the root's resolved turbo)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Effect.runSync(
   *   Lockfile.parse('{"lockfileVersion":1,"workspaces":{"":{}},"packages":{"turbo":["turbo@2.10.14","",{}]}}', {
   *     format: "bun"
   *   })
   * )
   * O.map(lockfile.rootPackage("turbo"), (pkg) => pkg.version) // => O.some("2.10.14")
   * ```
   *
   * @category getters
   */
  rootPackage(name: string): O.Option<ResolvedPackage> {
    return LockfileFormat.match(this.format, {
      bun: () => this.packageByInstanceId(name),
      npm: () => this.packageByInstanceId(`node_modules/${name}`),
      pnpm: () => this.#pnpmRootPackage(name),
      yarn: O.none<ResolvedPackage>
    })
  }

  #pnpmRootPackage(name: string): O.Option<ResolvedPackage> {
    return this.importer(".").pipe(
      O.flatMap((root) => root.dependency(name)),
      O.flatMap((dependency) =>
        O.flatMap(O.fromUndefinedOr(dependency.version), (version) => {
          if (Str.startsWith("link:")(version)) {
            const workspaceIds = A.map(this.workspacePackages, (pkg) => pkg.instanceId)
            return O.flatMap(resolveLinkTarget("", Str.slice(5)(version)), (target) =>
              O.flatMap(
                resolveImporterLink(target, WorkspaceSpecifier.is(dependency.specifier), {
                  instanceIds: MutableHashSet.fromIterable(workspaceIds),
                  importerPaths: MutableHashSet.fromIterable(workspaceIds),
                  publishDirTargets: MutableHashMap.fromIterable(publishDirEntriesOf(this.extension))
                }),
                (instanceId) => this.packageByInstanceId(instanceId)
              )
            )
          }
          const peerSuffix = O.fromUndefinedOr(dependency.peerSuffix)
          const versionOrAliasId = O.isSome(peerSuffix) ? `${version}${peerSuffix.value}` : version
          return O.orElse(this.packageByInstanceId(`${name}@${versionOrAliasId}`), () =>
            this.packageByInstanceId(versionOrAliasId)
          )
        })
      )
    )
  }

  /**
   * The workspace-local packages.
   *
   * **Example** (Count workspace-local packages)
   *
   * ```ts
   * import { Lockfile } from "@beep/lockfiles/Lockfile"
   *
   * const lockfile = Lockfile.make({ format: "npm", lockfileVersion: "3", packages: [], workspaceDependencies: [] })
   * lockfile.workspacePackages.length // => 0
   * ```
   *
   * @category getters
   */
  get workspacePackages(): ReadonlyArray<ResolvedPackage> {
    return A.filter(this.packages, (pkg) => pkg.isWorkspace)
  }
}

export declare namespace Lockfile {
  /**
   * `Lockfile` as it is encoded.
   *
   * @see {@link Lockfile} for the schema that checks fields such as `format` and `lockfileVersion`
   * @category models
   */
  export interface Encoded {
    readonly format: LockfileFormat.Encoded
    readonly lockfileVersion: string
    readonly packages: ReadonlyArray<ResolvedPackage.Encoded>
    readonly workspaceDependencies: ReadonlyArray<WorkspaceDependency.Encoded>
    readonly importers?: ReadonlyArray<LockfileImporter.Encoded>
    readonly extension?: LockfileExtension.Encoded
  }
}
