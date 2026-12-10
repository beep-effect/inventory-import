import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
import type { CatalogResolverShape } from "@beep/npm-spec/CatalogResolver"
import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
import type { DependencyResolutionError, WorkspaceResolverShape } from "@beep/npm-spec/WorkspaceResolver"
import { WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"
import type { PackageDecodeError } from "@beep/package-json/Package"
import { Package } from "@beep/package-json/Package"

const workspaceOf = (versions: Readonly<Record<string, string>>): Layer.Layer<WorkspaceResolver> =>
  Layer.sync(WorkspaceResolver, () => {
    const versionOf: WorkspaceResolverShape["versionOf"] = Effect.fn("WorkspaceResolver.versionOf")((name) =>
      Effect.succeed(R.get(versions, name))
    )
    return WorkspaceResolver.of({ versionOf })
  })

const catalogOf = (ranges: Readonly<Record<string, string>>): Layer.Layer<CatalogResolver> =>
  Layer.sync(CatalogResolver, () => {
    const rangeOf: CatalogResolverShape["rangeOf"] = dual(
      2,
      Effect.fn("CatalogResolver.rangeOf")((name: string, catalog: O.Option<string>) =>
        catalog.pipe(
          O.flatMap((key) => R.get(ranges, key)),
          O.orElse(() => R.get(ranges, name)),
          Effect.succeed
        )
      )
    )
    return CatalogResolver.of({ rangeOf })
  })

const decodeDeps = (deps: Readonly<Record<string, string>>) =>
  Package.decode({ name: "p", version: "1.0.0", dependencies: deps })

const noopResolvers = Layer.mergeAll(CatalogResolver.noop, WorkspaceResolver.noop)

describe("Package.resolve", () => {
  it.layer(Layer.mergeAll(workspaceOf({ lib: "1.2.3" }), catalogOf({ effect: "^3.10.0" })), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "rewrites workspace: and catalog: via the provided resolvers",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          PackageDecodeError | CatalogAssemblyError | DependencyResolutionError,
          CatalogResolver | WorkspaceResolver
        > {
          const pkg = yield* decodeDeps({ lib: "workspace:^", effect: "catalog:", lodash: "^4.0.0" })
          const resolved = yield* Package.resolve(pkg)
          assertSome(HashMap.get(resolved.dependencies, "lib"), "^1.2.3")
          assertSome(HashMap.get(resolved.dependencies, "effect"), "^3.10.0")
          assertSome(HashMap.get(resolved.dependencies, "lodash"), "^4.0.0")
        })
      )
    }
  )

  it.layer(noopResolvers, { timeout: "30 seconds" })((it) => {
    it.effect(
      "leaves specifiers untouched with the no-op default layers",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageDecodeError | CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver | WorkspaceResolver
      > {
        const pkg = yield* decodeDeps({ lib: "workspace:*" })
        const resolved = yield* Package.resolve(pkg)
        assertSome(HashMap.get(resolved.dependencies, "lib"), "workspace:*")
      })
    )
  })

  it.layer(
    Layer.mergeAll(
      workspaceOf({ star: "1.2.3", tilde: "1.2.3", caret: "1.2.3", explicit: "1.2.3" }),
      CatalogResolver.noop
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "applies every workspace: modifier form",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageDecodeError | CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver | WorkspaceResolver
      > {
        const pkg = yield* decodeDeps({
          star: "workspace:*",
          tilde: "workspace:~",
          caret: "workspace:^",
          explicit: "workspace:2.5.0"
        })
        const resolved = yield* Package.resolve(pkg)
        assertSome(HashMap.get(resolved.dependencies, "star"), "1.2.3")
        assertSome(HashMap.get(resolved.dependencies, "tilde"), "~1.2.3")
        assertSome(HashMap.get(resolved.dependencies, "caret"), "^1.2.3")
        assertSome(HashMap.get(resolved.dependencies, "explicit"), "2.5.0")
      })
    )
  })

  it.layer(Layer.mergeAll(WorkspaceResolver.noop, catalogOf({ react17: "^17.0.0" })), { timeout: "30 seconds" })(
    (it) => {
      it.effect(
        "resolves a named catalog",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          PackageDecodeError | CatalogAssemblyError | DependencyResolutionError,
          CatalogResolver | WorkspaceResolver
        > {
          const pkg = yield* decodeDeps({ react: "catalog:react17" })
          const resolved = yield* Package.resolve(pkg)
          assertSome(HashMap.get(resolved.dependencies, "react"), "^17.0.0")
        })
      )
    }
  )

  it.layer(Layer.mergeAll(workspaceOf({ "@x/charts": "2.0.0", charts: "1.5.0" }), CatalogResolver.noop), {
    timeout: "30 seconds"
  })((it) => {
    it.effect(
      "projects an alias-form workspace: specifier to npm:<target>@<projected>, keyed by the alias, versioned by the target",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageDecodeError | CatalogAssemblyError | DependencyResolutionError,
        CatalogResolver | WorkspaceResolver
      > {
        const pkg = yield* decodeDeps({ viz: "workspace:@x/charts@*", plot: "workspace:charts@^" })
        const resolved = yield* Package.resolve(pkg)
        assertSome(HashMap.get(resolved.dependencies, "viz"), "npm:@x/charts@2.0.0")
        assertSome(HashMap.get(resolved.dependencies, "plot"), "npm:charts@^1.5.0")
      })
    )
  })

  const assemblyFailure = CatalogAssemblyError.make({
    source: "Manifest",
    path: "pnpm-workspace.yaml",
    cause: new Error("unreadable")
  })
  const failingCatalog = Layer.sync(CatalogResolver, () => {
    const rangeOf: CatalogResolverShape["rangeOf"] = dual(
      2,
      Effect.fn("CatalogResolver.rangeOf")((_name: string, _catalog: O.Option<string>) => Effect.fail(assemblyFailure))
    )
    return CatalogResolver.of({ rangeOf })
  })
  it.layer(Layer.mergeAll(WorkspaceResolver.noop, failingCatalog), { timeout: "30 seconds" })((it) => {
    it.effect(
      "a CatalogAssemblyError from the resolver passes through typed and unwrapped",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PackageDecodeError | Package,
        CatalogResolver | WorkspaceResolver
      > {
        const pkg = yield* decodeDeps({ effect: "catalog:" })
        const error = yield* Package.resolve(pkg).pipe(Effect.flip)
        assert.instanceOf(error, CatalogAssemblyError)
        assert.strictEqual(
          error,
          assemblyFailure,
          "Package.resolve surfaces the resolver's typed error untouched, never re-wrapped or defected"
        )
      })
    )
  })
})
