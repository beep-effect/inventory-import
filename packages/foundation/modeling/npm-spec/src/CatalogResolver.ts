/**
 * The `CatalogResolver` service contract for resolving pnpm `catalog:` specifiers and its no-op default layer.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import type { CatalogAssemblyError } from "./CatalogAssemblyError.errors.ts"
import type { DependencyResolutionError } from "./WorkspaceResolver.ts"
import { $I } from "./internal/identity.ts"

/**
 * The service shape of {@link CatalogResolver}.
 *
 * @category services
 */
export interface CatalogResolverShape {
  /**
   * Resolve a package name and optional catalog name to its configured version range.
   */
  readonly rangeOf: {
    /**
     * Data-last: fix the catalog selector and return a resolver over a package name.
     *
     * **Example** (Resolve from a named catalog in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import { CatalogResolver, type CatalogResolverShape } from "@beep/npm-spec/CatalogResolver"
     *
     * const program = Effect.gen(function* () {
     *   const resolver: CatalogResolverShape = yield* CatalogResolver
     *   return yield* pipe("effect", resolver.rangeOf(O.some("build")))
     * })
     * void program
     * ```
     */
    (
      catalog: O.Option<string>
    ): (self: string) => Effect.Effect<O.Option<string>, CatalogAssemblyError | DependencyResolutionError>
    /**
     * Data-first: resolve a package name against an optional catalog name.
     *
     * **Example** (Resolve from the default catalog)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { CatalogResolver, type CatalogResolverShape } from "@beep/npm-spec/CatalogResolver"
     *
     * const program = Effect.gen(function* () {
     *   const resolver: CatalogResolverShape = yield* CatalogResolver
     *   return yield* resolver.rangeOf("effect", O.none())
     * })
     * void program
     * ```
     */
    (
      self: string,
      catalog: O.Option<string>
    ): Effect.Effect<O.Option<string>, CatalogAssemblyError | DependencyResolutionError>
  }
}

/**
 * Contract for resolving pnpm `catalog:` dependency specifiers to concrete version ranges.
 *
 * **Details**
 *
 * `rangeOf` takes a package name and an optional catalog name (`Option.none()` selects the default catalog) and
 * returns the configured range as `Option.some`, or `Option.none()` when absent.
 *
 * **Example** (Resolve a default catalog with the no-op resolver)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
 *
 * const program = Effect.gen(function* () {
 *   const resolver = yield* CatalogResolver
 *   return yield* resolver.rangeOf("effect", O.none())
 * })
 * void program
 * ```
 *
 * @category services
 */
export class CatalogResolver extends Context.Service<CatalogResolver, CatalogResolverShape>()(
  $I.id("CatalogResolver")
) {
  /**
   * No-op default layer whose `rangeOf` always succeeds with `Option.none()`.
   *
   * **Example** (Leave named catalogs unresolved)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
   *
   * const program = Effect.gen(function* () {
   *   const resolver = yield* CatalogResolver
   *   return yield* resolver.rangeOf("effect", O.some("build"))
   * })
   * void [program, CatalogResolver.noop]
   * ```
   *
   * @category layers
   */
  static readonly noop: Layer.Layer<CatalogResolver> = Layer.sync(CatalogResolver, () => {
    const rangeOf: CatalogResolverShape["rangeOf"] = dual(
      2,
      (
        _self: string,
        _catalog: O.Option<string>
      ): Effect.Effect<O.Option<string>, CatalogAssemblyError | DependencyResolutionError> =>
        Effect.succeedNone.pipe(Effect.withSpan("CatalogResolver.rangeOf"))
    )
    return CatalogResolver.of({ rangeOf })
  })
}
