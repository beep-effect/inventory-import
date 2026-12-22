/**
 * One declared dependency of a workspace importer: its classified specifier, its dependency section and, for pnpm, the
 * resolved version and peer suffix.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DependencyField } from "@beep/npm-spec/DependencySection"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"

import { $I } from "./internal/identity.ts"

/**
 * One declared dependency of one workspace importer, as the lockfile records it.
 *
 * **Details**
 *
 * - `name` — the dependency's package name.
 * - `specifier` — the declared range, typed through `@beep/npm-spec`'s `DependencySpecifier.FromString` codec: the
 *   decoded value is a tag-matchable `ClassifiedSpecifier` (`Catalog`, `Workspace`, `Range`, `DistTag`, `Raw`), while
 *   encoding round-trips the exact original string byte-for-byte.
 * - `version` — the concrete resolved version, populated by pnpm only. pnpm records `{ specifier, version }` per
 *   importer dependency, and the parser splits pnpm's peer-disambiguation suffix off into `peerSuffix`, so `version` is
 *   always the plain version or a non-registry resolution (`link:` or `file:` protocol strings). A `file:` resolution is
 *   suffixed like a registry version when the package declares peers and is split the same way; a `link:` is never
 *   suffixed and passes through verbatim. bun and npm record resolved versions on their package entries instead, so for
 *   those formats `version` is absent and a consumer joins by `name` against `Lockfile.packages`.
 * - `peerSuffix` — pnpm's peer-disambiguation context: the raw parenthesized chain the lockfile recorded after the
 *   version, present only when recorded.
 * - `depType` — which dependency map declared it, spelled with `DependencyField`.
 *
 * **Example** (Round-trip a declared dependency specifier)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ImporterDependency } from "@beep/lockfiles/ImporterDependency"
 *
 * const roundTrip = Effect.gen(function* () {
 *   const dependency = yield* ImporterDependency.decodeUnknownEffect({
 *     name: "effect",
 *     specifier: "^4.0.0",
 *     version: "4.0.0",
 *     depType: "dependencies"
 *   })
 *   const encoded = yield* ImporterDependency.encodeEffect(dependency)
 *   return encoded.specifier
 * })
 *
 * Effect.runSync(roundTrip) // => "^4.0.0"
 * ```
 *
 * @see {@link ImporterDependency.Encoded} for fields such as `name` and `specifier`
 * @see {@link DependencyField} for the manifest section containing the dependency
 * @see {@link DependencySpecifier} for the syntax accepted for a dependency
 * @category models
 */
export class ImporterDependency extends S.Opaque<ImporterDependency, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "Dependency package declared by this workspace importer."
      })
    ),
    specifier: DependencySpecifier.FromString.pipe(
      S.annotateKey({
        description:
          "Declared dependency range or protocol, classified for inspection while preserving its exact original spelling when encoded."
      })
    ),
    version: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "pnpm-recorded resolved version or protocol resolution with peer context removed; absent for bun and npm."
      })
    ),
    peerSuffix: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Raw parenthesized peer context following a pnpm importer dependency's resolution, present only when recorded."
      })
    ),
    depType: DependencyField.pipe(
      S.annotateKey({
        description: "Dependency section that declared this entry: runtime, development, peer or optional."
      })
    )
  }).pipe(
    $I.annotate("ImporterDependency", {
      description: "One declared dependency of one workspace importer, as the lockfile records it."
    })
  )
) {
  /**
   * Decodes an encoded {@link ImporterDependency} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(ImporterDependency)

  /**
   * Decodes an unknown value into an {@link ImporterDependency} in `Effect`.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(ImporterDependency)

  /**
   * Encodes an {@link ImporterDependency} into its wire form in `Effect`.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(ImporterDependency)

  /**
   * Structural equivalence over two {@link ImporterDependency} values.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(ImporterDependency)

  /**
   * Guards whether an unknown value is an {@link ImporterDependency}.
   *
   * @category predicates
   */
  static readonly is = S.is(ImporterDependency)
}

export declare namespace ImporterDependency {
  /**
   * `ImporterDependency` as it is encoded.
   *
   * @see {@link ImporterDependency} for the schema that checks fields such as `name` and `specifier`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly specifier: string
    readonly version?: string
    readonly peerSuffix?: string
    readonly depType: DependencyField.Encoded
  }
}
