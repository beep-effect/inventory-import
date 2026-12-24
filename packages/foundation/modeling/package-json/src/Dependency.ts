/**
 * The single `Dependency` model — one class carrying a `kind` field (`Prod` / `Dev` / `Peer` / `Optional`) rather
 * than one class per map. The protocol getters delegate to `@beep/npm-spec`'s `DependencySpecifier`; `kind` types
 * against `@beep/npm-spec`'s `DependencyKind`.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { DependencyKind } from "@beep/npm-spec/DependencySection"
import type { DependencyProtocol } from "@beep/npm-spec/DependencySpecifier"
import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
import type { Range } from "@beep/semver/Range"

import { $I } from "./internal/identity.ts"

/**
 * A resolved dependency entry pairing a package name with its version specifier and the `kind` of map it came from (`@beep/npm-spec`'s `DependencyKind`). The protocol predicates delegate to `DependencySpecifier`.
 *
 * **Example** (Inspect a production dependency)
 *
 * ```ts
 * import { Dependency } from "@beep/package-json/Dependency"
 *
 * const dependency = Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" })
 * dependency.isRange // => true
 * ```
 *
 * @see {@link Dependency.Encoded} for fields such as `name` and `specifier`
 * @see {@link DependencySpecifier} for the accepted forms of a dependency request
 * @see {@link DependencyKind} for the section that declares a dependency
 * @category models
 */
export class Dependency extends S.Class<Dependency, { readonly brand: unique symbol }>($I.id("Dependency"))(
  {
    /**
     * The package name.
     *
     * **Example** (Read the package name)
     *
     * ```ts
     * import { Dependency } from "@beep/package-json/Dependency"
     *
     * const dependency = Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" })
     * dependency.name // => "effect"
     * ```
     *
     * @category getters
     */
    name: S.String.pipe(S.annotateKey({ description: "The package name." })),
    /**
     * The raw version specifier.
     *
     * **Example** (Read the original specifier)
     *
     * ```ts
     * import { Dependency } from "@beep/package-json/Dependency"
     *
     * const dependency = Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" })
     * dependency.specifier // => "^4.0.0"
     * ```
     *
     * @category getters
     */
    specifier: S.String.pipe(S.annotateKey({ description: "The raw version specifier." })),
    /**
     * Which dependency map this entry came from.
     *
     * **Example** (Read the dependency section)
     *
     * ```ts
     * import { Dependency } from "@beep/package-json/Dependency"
     *
     * const dependency = Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Dev" })
     * dependency.kind // => "Dev"
     * ```
     *
     * @category getters
     */
    kind: DependencyKind.pipe(S.annotateKey({ description: "Which dependency map this entry came from." })),
    /**
     * For `Peer` dependencies, whether the peer is optional (from `peerDependenciesMeta`).
     *
     * **Example** (Inspect an optional peer)
     *
     * ```ts
     * import { Dependency } from "@beep/package-json/Dependency"
     *
     * const dependency = Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Peer", isOptional: true })
     * dependency.isOptional // => true
     * ```
     *
     * @category getters
     */
    isOptional: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "For `Peer` dependencies, whether the peer is optional (from `peerDependenciesMeta`)."
      })
    )
  },
  {
    description:
      "A resolved dependency entry pairing a package name with its version specifier and the `kind` of map it came from (`@beep/npm-spec`'s `DependencyKind`). The protocol predicates delegate to `DependencySpecifier`."
  }
) {
  static readonly is = S.is(Dependency)
  static readonly decodeEffect = S.decodeEffect(Dependency)
  static readonly encodeEffect = S.encodeEffect(Dependency)
  static readonly equivalence = S.toEquivalence(Dependency)

  /**
   * The classified protocol, or `None` for an empty specifier.
   *
   * **Example** (Classify a range and an empty specifier)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" }).protocol // => O.some("range")
   * O.isNone(Dependency.make({ name: "effect", specifier: "", kind: "Prod" }).protocol) // => true
   * ```
   *
   * @category getters
   */
  get protocol(): O.Option<DependencyProtocol> {
    return Str.isEmpty(this.specifier) ? O.none() : O.some(DependencySpecifier.protocolOf(this.specifier))
  }

  /**
   * Parse the specifier as a semver `Range`, `None` when it is not a range.
   *
   * **Example** (Distinguish ranges from workspace references)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * O.isSome(Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" }).range) // => true
   * O.isNone(Dependency.make({ name: "effect", specifier: "workspace:^", kind: "Prod" }).range) // => true
   * ```
   *
   * @category getters
   */
  get range(): O.Option<Range> {
    return DependencySpecifier.parseRange(this.specifier)
  }

  /**
   * Whether the specifier points to a local path.
   *
   * **Example** (Detect a local file dependency)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "file:../effect", kind: "Prod" }).isLocal // => true
   * ```
   *
   * @category predicates
   */
  get isLocal(): boolean {
    return DependencySpecifier.isLocal(this.specifier)
  }

  /**
   * Whether the specifier uses the `link:` protocol.
   *
   * **Example** (Detect a linked dependency)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "link:../effect", kind: "Prod" }).isLink // => true
   * ```
   *
   * @category predicates
   */
  get isLink(): boolean {
    return DependencySpecifier.isLink(this.specifier)
  }

  /**
   * Whether the specifier uses the `portal:` protocol.
   *
   * **Example** (Detect a portal dependency)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "portal:../effect", kind: "Prod" }).isPortal // => true
   * ```
   *
   * @category predicates
   */
  get isPortal(): boolean {
    return DependencySpecifier.isPortal(this.specifier)
  }

  /**
   * Whether the specifier uses the `catalog:` protocol.
   *
   * **Example** (Detect a catalog reference)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "catalog:", kind: "Prod" }).isCatalog // => true
   * ```
   *
   * @category predicates
   */
  get isCatalog(): boolean {
    return DependencySpecifier.isCatalog(this.specifier)
  }

  /**
   * Whether the specifier uses the `workspace:` protocol.
   *
   * **Example** (Detect a workspace reference)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "workspace:^", kind: "Prod" }).isWorkspace // => true
   * ```
   *
   * @category predicates
   */
  get isWorkspace(): boolean {
    return DependencySpecifier.isWorkspace(this.specifier)
  }

  /**
   * Whether the specifier is an unresolved `catalog:` or `workspace:` protocol.
   *
   * **Example** (Detect an unresolved workspace reference)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "workspace:^", kind: "Prod" }).isUnresolved // => true
   * ```
   *
   * @category predicates
   */
  get isUnresolved(): boolean {
    return this.isCatalog || this.isWorkspace
  }

  /**
   * Whether the specifier resolves to a git source.
   *
   * **Example** (Detect a Git dependency)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "git+https://github.com/Effect-TS/effect.git", kind: "Prod" }).isGit // => true
   * ```
   *
   * @category predicates
   */
  get isGit(): boolean {
    return DependencySpecifier.isGit(this.specifier)
  }

  /**
   * Whether the specifier is a parseable semver range.
   *
   * **Example** (Detect a semantic version range)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" }).isRange // => true
   * ```
   *
   * @category predicates
   */
  get isRange(): boolean {
    return DependencySpecifier.isRange(this.specifier)
  }

  /**
   * Whether the specifier is a dist-tag.
   *
   * **Example** (Detect a distribution tag)
   *
   * ```ts
   * import { Dependency } from "@beep/package-json/Dependency"
   *
   * Dependency.make({ name: "effect", specifier: "latest", kind: "Prod" }).isTag // => true
   * ```
   *
   * @category predicates
   */
  get isTag(): boolean {
    return DependencySpecifier.isTag(this.specifier)
  }
}

export declare namespace Dependency {
  /**
   * `Dependency` as it is encoded.
   *
   * @see {@link Dependency} for the schema that checks fields such as `name` and `specifier`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly specifier: string
    readonly kind: DependencyKind.Encoded
    readonly isOptional?: boolean
  }
}

/**
 * A {@link Dependency} whose specifier is an unresolved `catalog:` or `workspace:` protocol.
 *
 * @category models
 */
export type UnresolvedDependency = Dependency & { readonly isUnresolved: true }

/**
 * Narrows a dependency-like value to {@link UnresolvedDependency}, preserving the concrete type.
 *
 * **Example** (Recognize an unresolved dependency)
 *
 * ```ts
 * import { Dependency, isUnresolvedDependency } from "@beep/package-json/Dependency"
 *
 * isUnresolvedDependency(Dependency.make({ name: "effect", specifier: "catalog:", kind: "Prod" })) // => true
 * isUnresolvedDependency(Dependency.make({ name: "effect", specifier: "^4.0.0", kind: "Prod" })) // => false
 * ```
 *
 * @category predicates
 */
export const isUnresolvedDependency = <T extends { readonly isUnresolved: boolean }>(
  dependency: T
): dependency is T & { readonly isUnresolved: true } => dependency.isUnresolved === true
