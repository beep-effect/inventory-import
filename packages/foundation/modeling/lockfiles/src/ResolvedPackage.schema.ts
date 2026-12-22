/**
 * A package instance resolved from a lockfile, with its declared peers and its verified outgoing edges.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { IntegrityHash } from "@beep/npm-spec/IntegrityHash"
import * as O from "@beep/utils/Option"

import { $I } from "./internal/identity.ts"
import { peerMetaEntrySchema } from "./internal/statics.ts"

const EMPTY_DEPENDENCIES: R.ReadonlyRecord<string, string> = R.empty<string, string>()

const EMPTY_PEER_META: R.ReadonlyRecord<string, { readonly optional: boolean }> = R.empty<
  string,
  { readonly optional: boolean }
>()

const EMPTY_EDGE_NAMES: ReadonlyArray<string> = []

/**
 * A package resolved from a lockfile.
 *
 * **Details**
 *
 * The common shape every format's entries normalize into:
 *
 * - `instanceId` — the lockfile-native identity of this instance, verbatim: pnpm's snapshot key
 *   (`react-dom@18.3.1(react@17.0.2)`), npm's full nested package key, bun's
 *   `packages` key or yarn's locator (`react-dom@npm:18.3.1`). It is opaque — no scheme is
 *   synthesized and none should be parsed by a consumer; it exists so `resolved` can name an instance, and so two
 *   peer-resolved variants of one `name@version` stay distinguishable.
 * - `name` — the resolved package name. For pnpm workspace packages straight out of `Lockfile.parse` this is the
 *   importer path until `Lockfile#withImporterNames` rewrites it.
 * - `version` — the resolved version string (pnpm workspace packages carry `"0.0.0"`; the lockfile does not record
 *   their real versions).
 * - `integrity` — optional `IntegrityHash`, covering npm/pnpm `sha512-...` SRI and yarn Berry's `10c0/...` cache
 *   checksums. An absent integrity is omitted; a present but unparseable integrity fails parsing at validation rather
 *   than being silently dropped.
 * - `alias` — the name this instance is installed under when it differs from `name`: an `npm:` alias recorded by bun
 *   and npm. Omitted when the two agree, and omitted by pnpm and yarn which record aliases on dependency edges instead.
 *   Read it through {@link ResolvedPackage.installName}.
 * - `isWorkspace` — `true` for workspace-local packages.
 * - `relativePath` — the workspace-relative directory for workspace packages, when the lockfile records one.
 * - `dependencies` — the package's own dependency map, defaulting to `{}` at construction and when decoding.
 * - `peerDependencies` — the package's declared peer ranges, keyed by peer name.
 * - `peerDependenciesMeta` — the per-peer flags, normalized to `{ optional: boolean }`. bun's `optionalPeers` array is
 *   normalized into this shape. A peer with no meta entry is required.
 * - `resolved` — this instance's verified outgoing edges: dependency (and, where recorded, peer) name to target
 *   `instanceId`. An edge that cannot be resolved honestly is omitted, never guessed.
 * - `unresolvedEdges` — dependency names whose edge the lockfile records but this model could not name. Absent
 *   declarations are not unresolved edges.
 *
 * All four record fields (`dependencies`, `peerDependencies`, `peerDependenciesMeta`, `resolved`) default to `{}` and
 * `unresolvedEdges` defaults to `[]` at construction and when decoding.
 *
 * **Example** (Inspect empty dependency defaults)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
 *
 * const pkg = ResolvedPackage.make({
 *   name: "effect",
 *   version: "4.0.2",
 *   instanceId: "node_modules/effect",
 *   isWorkspace: false
 * })
 * R.size(pkg.resolved) // => 0
 * ```
 *
 * @see {@link ResolvedPackage.Encoded} for fields such as `name` and `version`
 * @see {@link IntegrityHash} for the integrity value for the resolved package
 * @category models
 */
export class ResolvedPackage extends S.Class<ResolvedPackage, { readonly brand: unique symbol }>(
  $I.id("ResolvedPackage")
)(
  {
    name: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "Resolved package name; pnpm workspace entries initially carry importer paths until rewritten with manifest names."
      })
    ),
    version: S.String.pipe(
      S.annotateKey({
        description:
          "Resolved package version; pnpm workspace entries use `0.0.0` because their actual versions are absent from the lockfile."
      })
    ),
    instanceId: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "Opaque, verbatim lockfile identity distinguishing this package instance, including separate peer-resolved variants."
      })
    ),
    integrity: S.optionalKey(IntegrityHash).pipe(
      S.annotateKey({
        description: "Package integrity recorded by the lockfile, including SRI hashes and yarn Berry cache checksums."
      })
    ),
    alias: S.optionalKey(S.NonEmptyString).pipe(
      S.annotateKey({
        description:
          "Install name of an aliased instance when it differs from the real package name, as bun and npm record an npm alias."
      })
    ),
    isWorkspace: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether this instance represents a workspace-local package."
      })
    ),
    relativePath: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Workspace-relative package directory, when recorded by the lockfile."
      })
    ),
    dependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description:
          "Package dependency entries recorded by the lockfile, keyed by dependency name and defaulting to an empty map."
      }),
      S.withDecodingDefaultKey(Effect.succeed(EMPTY_DEPENDENCIES)),
      S.withConstructorDefault(Effect.succeed(EMPTY_DEPENDENCIES))
    ),
    peerDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description:
          "Declared peer dependency ranges keyed by package name, independently of which instances actually resolved."
      }),
      S.withDecodingDefaultKey(Effect.succeed(EMPTY_DEPENDENCIES)),
      S.withConstructorDefault(Effect.succeed(EMPTY_DEPENDENCIES))
    ),
    peerDependenciesMeta: S.Record(S.String, peerMetaEntrySchema()).pipe(
      S.annotateKey({
        description:
          "Per-peer optionality flags normalized across lockfile formats; peers without metadata are required."
      }),
      S.withDecodingDefaultKey(Effect.succeed(EMPTY_PEER_META)),
      S.withConstructorDefault(Effect.succeed(EMPTY_PEER_META))
    ),
    resolved: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description:
          "Dependency and recorded peer names mapped to verified target instance identities in this package's resolution context."
      }),
      S.withDecodingDefaultKey(Effect.succeed(EMPTY_DEPENDENCIES)),
      S.withConstructorDefault(Effect.succeed(EMPTY_DEPENDENCIES))
    ),
    unresolvedEdges: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Dependency names with recorded lockfile edges whose target instances could not be identified, excluding genuinely absent edges."
      }),
      S.withDecodingDefaultKey(Effect.succeed(EMPTY_EDGE_NAMES)),
      S.withConstructorDefault(Effect.succeed(EMPTY_EDGE_NAMES))
    )
  },
  {
    description: "A package resolved from a lockfile."
  }
) {
  /**
   * Decodes an encoded {@link ResolvedPackage} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ResolvedPackage)

  /**
   * Decodes an unknown value into a {@link ResolvedPackage} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ResolvedPackage)

  /**
   * Encodes a {@link ResolvedPackage} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ResolvedPackage)

  /**
   * Structural equivalence over two {@link ResolvedPackage} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(ResolvedPackage)

  /**
   * Guards whether an unknown value is a {@link ResolvedPackage}.
   *
   * @category predicates
   */
  static readonly is = S.is(ResolvedPackage)

  /**
   * The name this instance is installed under: its `alias` when the lockfile records one, otherwise its `name`.
   *
   * **Details**
   *
   * A consumer asking whether anything is installed under a name reads this rather than `name`, because an aliased
   * instance answers to its alias in `node_modules` and to its real name in the registry.
   *
   * **Gotchas**
   *
   * Only bun and npm lockfiles name an instance's install position, so only their instances carry an `alias`. A pnpm or
   * yarn instance is keyed by its real name and may be installed under several aliases recorded on dependency edges, so
   * for them this is always `name`.
   *
   * **Example** (Read an aliased install name)
   *
   * ```ts
   * import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
   *
   * const pkg = ResolvedPackage.make({
   *   name: "string-width",
   *   alias: "string-width-cjs",
   *   version: "4.2.3",
   *   instanceId: "string-width-cjs",
   *   isWorkspace: false
   * })
   * pkg.installName // => "string-width-cjs"
   * ```
   *
   * @category getters
   */
  get installName(): string {
    const alias = O.fromUndefinedOr(this.alias)
    if (O.isSome(alias)) return alias.value
    return this.name
  }

  /**
   * This package under another name, with every other field carried over.
   *
   * **Details**
   *
   * The rename `Lockfile#withImporterNames` applies to pnpm workspace rows. Returns this instance unchanged when `name`
   * already equals `this.name`.
   *
   * **Example** (Rename a workspace package)
   *
   * ```ts
   * import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
   *
   * const pkg = ResolvedPackage.make({
   *   name: "packages/core",
   *   version: "0.0.0",
   *   instanceId: "packages/core",
   *   isWorkspace: true
   * })
   * pkg.withName("@acme/core").name // => "@acme/core"
   * ```
   *
   * @category combinators
   */
  withName(name: string): ResolvedPackage {
    if (name === this.name) return this
    return ResolvedPackage.make({
      name,
      version: this.version,
      instanceId: this.instanceId,
      isWorkspace: this.isWorkspace,
      dependencies: this.dependencies,
      peerDependencies: this.peerDependencies,
      peerDependenciesMeta: this.peerDependenciesMeta,
      resolved: this.resolved,
      unresolvedEdges: this.unresolvedEdges,
      ...O.getSomesStruct({
        integrity: O.fromUndefinedOr(this.integrity),
        alias: O.fromUndefinedOr(this.alias),
        relativePath: O.fromUndefinedOr(this.relativePath)
      })
    })
  }
}

export declare namespace ResolvedPackage {
  /**
   * `ResolvedPackage` as it is encoded.
   *
   * @see {@link ResolvedPackage} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version: string
    readonly instanceId: string
    readonly integrity?: IntegrityHash.Encoded
    readonly alias?: string
    readonly isWorkspace: boolean
    readonly relativePath?: string
    readonly dependencies?: { readonly [x: string]: string }
    readonly peerDependencies?: { readonly [x: string]: string }
    readonly peerDependenciesMeta?: { readonly [x: string]: { readonly optional: boolean } }
    readonly resolved?: { readonly [x: string]: string }
    readonly unresolvedEdges?: ReadonlyArray<string>
  }
}
