import { describe, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
import type { CatalogResolverShape } from "@beep/npm-spec/CatalogResolver"
import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
import type { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"

describe("CatalogResolver", () => {
  layer(CatalogResolver.noop, { timeout: "30 seconds" })("no-op default layer", (it) => {
    it.effect(
      "rangeOf returns none for the default catalog",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver
      > {
        const resolver = yield* CatalogResolver
        const range = yield* resolver.rangeOf("effect", O.none())
        assertNone(range)
      })
    )

    it.effect(
      "rangeOf returns none for a named catalog",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver
      > {
        const resolver = yield* CatalogResolver
        const range = yield* resolver.rangeOf("typescript", O.some("build"))
        assertNone(range)
      })
    )
  })

  describe("a stub over a fixed catalog map proves the contract implementable and threads packageName and catalog", () => {
    const catalogs = HashMap.make(
      ["default", HashMap.make(["effect", "^4.0.0"])],
      ["build", HashMap.make(["typescript", "^5.9.0"])]
    )
    const StubCatalogResolver = Layer.sync(CatalogResolver, () => {
      const rangeOf: CatalogResolverShape["rangeOf"] = dual(
        2,
        (
          self: string,
          catalog: O.Option<string>
        ): Effect.Effect<O.Option<string>, CatalogAssemblyError | DependencyResolutionError> => {
          const name = O.isSome(catalog) ? catalog.value : "default"
          return catalogs.pipe(
            HashMap.get(name),
            O.flatMap(HashMap.get(self)),
            Effect.succeed,
            Effect.withSpan("CatalogResolver.rangeOf")
          )
        }
      )
      return CatalogResolver.of({ rangeOf })
    })

    layer(StubCatalogResolver)((it) => {
      it.effect(
        "resolves a package in the default catalog",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          CatalogAssemblyError | DependencyResolutionError,
          CatalogResolver
        > {
          const resolver = yield* CatalogResolver
          const range = yield* resolver.rangeOf("effect", O.none())
          assertSome(range, "^4.0.0")
        })
      )

      it.effect(
        "resolves a package in a named catalog",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          CatalogAssemblyError | DependencyResolutionError,
          CatalogResolver
        > {
          const resolver = yield* CatalogResolver
          const range = yield* resolver.rangeOf("typescript", O.some("build"))
          assertSome(range, "^5.9.0")
        })
      )

      it.effect(
        "returns none for an unknown package",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          CatalogAssemblyError | DependencyResolutionError,
          CatalogResolver
        > {
          const resolver = yield* CatalogResolver
          const range = yield* resolver.rangeOf("does-not-exist", O.none())
          assertNone(range)
        })
      )
    })
  })
})
