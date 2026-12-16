import { assert, describe, it, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"

import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
import type { CatalogResolverShape } from "@beep/npm-spec/CatalogResolver"
import { CatalogResolver } from "@beep/npm-spec/CatalogResolver"
import { DependencyField } from "@beep/npm-spec/DependencySection"
import { Manifest, ManifestDecodeError, UnresolvedDependencyError } from "@beep/npm-spec/Manifest"
import type { WorkspaceResolverShape } from "@beep/npm-spec/WorkspaceResolver"
import { DependencyResolutionError, WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"

type ResolveError = CatalogAssemblyError | DependencyResolutionError | UnresolvedDependencyError
type ResolveServices = CatalogResolver | WorkspaceResolver

const makeCatalogRangeOf = (
  fn: (
    packageName: string,
    catalog: O.Option<string>
  ) => Effect.Effect<O.Option<string>, CatalogAssemblyError | DependencyResolutionError>
): CatalogResolverShape["rangeOf"] => dual(2, fn)

const makeWorkspaceVersionOf = (
  fn: (packageName: string) => Effect.Effect<O.Option<string>, DependencyResolutionError>
): WorkspaceResolverShape["versionOf"] => fn

describe("Manifest.decode and the wire codec", () => {
  it.effect(
    "partitions the four dependency fields into typed members and everything else into rest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError> {
      const manifest = yield* Manifest.decode({
        name: "app",
        version: "0.1.0",
        scripts: { build: "tsc" },
        dependencies: { effect: "^4.0.0" },
        devDependencies: { typescript: "^6.0.0" }
      })
      assert.deepStrictEqual(manifest.dependencies, { effect: "^4.0.0" })
      assert.deepStrictEqual(manifest.devDependencies, { typescript: "^6.0.0" })
      assert.strictEqual(manifest.peerDependencies, undefined)
      assert.strictEqual(manifest.optionalDependencies, undefined)
      assert.deepStrictEqual(manifest.rest, { name: "app", version: "0.1.0", scripts: { build: "tsc" } })
    })
  )

  it.effect(
    "round-trips unknown top-level fields with no literal rest key on the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError> {
      const input = {
        name: "app",
        version: "0.1.0",
        private: true,
        exports: { ".": "./index.js" },
        dependencies: { effect: "catalog:" },
        pnpm: { overrides: {} }
      }
      const manifest = yield* Manifest.decode(input)
      const record = manifest.toRecord()
      assert.isFalse("rest" in record)
      assert.deepStrictEqual(record, input)
    })
  )

  it.effect(
    "round-trips an own __proto__ unknown field as data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError> {
      const input = { name: "p", ["__proto__"]: { marker: 1 } }
      assert.deepStrictEqual(R.keys(input), ["name", "__proto__"])
      const manifest = yield* Manifest.decode(input)
      const record = manifest.toRecord()
      assert.deepStrictEqual(R.keys(record), ["name", "__proto__"])
      assert.deepStrictEqual(R.get(record, "__proto__"), O.some({ marker: 1 }))
      assert.deepStrictEqual(record, input)
    })
  )

  it("typed dependency fields win over a collision in rest", () => {
    const manifest = Manifest.make({
      dependencies: { effect: "^4.0.0" },
      rest: { dependencies: { effect: "wrong" }, ["__proto__"]: { marker: 1 } }
    })
    const record = manifest.toRecord()
    assert.deepStrictEqual(record.dependencies, { effect: "^4.0.0" })
    assert.deepStrictEqual(R.get(record, "__proto__"), O.some({ marker: 1 }))
  })

  it.effect(
    "ManifestDecodeError encodes the originating cause stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cause = new Error("invalid dependency field")
      const stack = cause.stack
      assertDefined(stack)
      const encoded = yield* ManifestDecodeError.encodeEffect(ManifestDecodeError.make({ cause }))
      assert.deepStrictEqual(encoded.cause, { name: cause.name, message: cause.message, stack })
    })
  )

  it.effect(
    "a manifest with no dependency fields at all round-trips through an empty typed surface",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError> {
      const manifest = yield* Manifest.decode({ name: "app", license: "MIT" })
      assert.isFalse(manifest.needsResolution)
      assert.deepStrictEqual(manifest.toRecord(), { name: "app", license: "MIT" })
    })
  )

  it.effect(
    "a non-record dependency field fails typed as ManifestDecodeError, never a SchemaError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest> {
      const error = yield* Effect.flip(Manifest.decode({ dependencies: "oops" }))
      assert.instanceOf(error, ManifestDecodeError)
      assert.strictEqual(error.message, "Failed to decode manifest")
    })
  )

  it.effect(
    "a non-string dependency value fails typed as ManifestDecodeError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest> {
      const error = yield* Effect.flip(Manifest.decode({ dependencies: { effect: 42 } }))
      assert.instanceOf(error, ManifestDecodeError)
    })
  )

  it.effect(
    "a non-record input fails typed as ManifestDecodeError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest> {
      const error = yield* Effect.flip(Manifest.decode("not a manifest"))
      assert.instanceOf(error, ManifestDecodeError)
    })
  )
})

describe("Manifest.needsResolution", () => {
  it("is true when any dependency field carries a catalog: specifier", () => {
    assert.isTrue(Manifest.make({ dependencies: { effect: "catalog:" } }).needsResolution)
    assert.isTrue(Manifest.make({ devDependencies: { typescript: "catalog:build" } }).needsResolution)
  })

  it("is true when any dependency field carries a workspace: specifier", () => {
    assert.isTrue(Manifest.make({ peerDependencies: { "@x/a": "workspace:*" } }).needsResolution)
    assert.isTrue(Manifest.make({ optionalDependencies: { "@x/b": "workspace:^1.0.0" } }).needsResolution)
  })

  it("is false when every specifier is a plain range, tag, or other protocol", () => {
    assert.isFalse(
      Manifest.make({
        dependencies: { effect: "^4.0.0", lodash: "latest", local: "file:../x" },
        devDependencies: { typescript: "^6.0.0" }
      }).needsResolution
    )
  })

  it("is false for a manifest with no dependency fields at all", () => {
    assert.isFalse(Manifest.make({}).needsResolution)
    assert.isFalse(Manifest.make({ rest: { name: "app", version: "0.1.0" } }).needsResolution)
  })
})

const catalogs = HashMap.make(
  ["default", HashMap.make(["effect", "^4.0.0"])],
  ["build", HashMap.make(["typescript", "^6.0.0"])]
)
const versions = HashMap.make(
  ["@x/a", "1.2.3"],
  ["@x/b", "2.0.0"],
  ["@x/c", "3.1.0"],
  ["@x/d", "4.5.6"],
  ["charts", "5.0.0"]
)
const StubResolversOverFixedMaps = Layer.mergeAll(
  Layer.sync(CatalogResolver, () => {
    const rangeOf: CatalogResolverShape["rangeOf"] = makeCatalogRangeOf((self, catalog) =>
      O.match(catalog, {
        onNone: () => HashMap.get(catalogs, "default"),
        onSome: (key) => HashMap.get(catalogs, key)
      }).pipe(O.flatMap(HashMap.get(self)), Effect.succeed)
    )
    return CatalogResolver.of({ rangeOf })
  }),
  Layer.sync(WorkspaceResolver, () => {
    const versionOf: WorkspaceResolverShape["versionOf"] = makeWorkspaceVersionOf((packageName) =>
      versions.pipe(HashMap.get(packageName), Effect.succeed)
    )
    return WorkspaceResolver.of({ versionOf })
  })
)

describe("Manifest.resolve", () => {
  layer(
    Layer.mergeAll(
      Layer.sync(CatalogResolver, () => {
        const rangeOf: CatalogResolverShape["rangeOf"] = makeCatalogRangeOf(() => Effect.succeedSome("^4.0.0"))
        return CatalogResolver.of({ rangeOf })
      }),
      Layer.sync(WorkspaceResolver, () => {
        const versionOf: WorkspaceResolverShape["versionOf"] = makeWorkspaceVersionOf(() => Effect.succeedSome("1.2.3"))
        return WorkspaceResolver.of({ versionOf })
      })
    )
  )((it) => {
    for (const [specifier, expected] of [
      ["1.0.0", "1.0.0"],
      ["catalog:", "^4.0.0"],
      ["catalog:build", "^4.0.0"],
      ["workspace:^", "^1.2.3"],
      ["workspace:@x/a@*", "npm:@x/a@1.2.3"]
    ] as const) {
      it.effect(
        `preserves every own dependency key, including __proto__, for ${specifier}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError | ResolveError, ResolveServices> {
          for (const field of DependencyField.literals) {
            const section = { ["__proto__"]: specifier, constructor: specifier, toString: specifier, p: specifier }
            const manifest = yield* Manifest.decode(R.singleton<string, typeof section>(field, section))
            assert.deepStrictEqual(manifest[field], section)
            const resolved = yield* manifest.resolve()
            const output = resolved[field]
            assertDefined(output)
            assert.deepStrictEqual(R.keys(output), ["__proto__", "constructor", "toString", "p"])
            assert.deepStrictEqual(R.get(output, "__proto__"), O.some(expected))
            assert.deepStrictEqual(output, {
              ["__proto__"]: expected,
              constructor: expected,
              toString: expected,
              p: expected
            })
            assert.deepStrictEqual(resolved.toRecord(), R.singleton<string, typeof output>(field, output))
            assert.deepStrictEqual(manifest.toRecord(), R.singleton<string, typeof section>(field, section))
          }
        })
      )
    }
  })

  layer(StubResolversOverFixedMaps)((it) => {
    it.effect(
      "projects a mixed manifest and preserves everything else",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError | ResolveError, ResolveServices> {
        const manifest = yield* Manifest.decode({
          name: "app",
          version: "0.1.0",
          scripts: { build: "tsc" },
          dependencies: { effect: "catalog:", "@x/a": "workspace:*", lodash: "^4.17.0" },
          devDependencies: { typescript: "catalog:build", "@x/b": "workspace:^" },
          peerDependencies: { "@x/c": "workspace:~" },
          optionalDependencies: { "@x/d": "workspace:4.0.0" }
        })
        const snapshot = manifest.toRecord()

        const resolved = yield* manifest.resolve()

        assert.deepStrictEqual(resolved.toRecord(), {
          name: "app",
          version: "0.1.0",
          scripts: { build: "tsc" },
          dependencies: { effect: "^4.0.0", "@x/a": "1.2.3", lodash: "^4.17.0" },
          devDependencies: { typescript: "^6.0.0", "@x/b": "^2.0.0" },
          peerDependencies: { "@x/c": "~3.1.0" },
          optionalDependencies: { "@x/d": "4.0.0" }
        })
        assert.notStrictEqual(resolved, manifest)
        assert.notStrictEqual(resolved.dependencies, manifest.dependencies)
        assert.deepStrictEqual(manifest.toRecord(), snapshot)
        assert.deepStrictEqual(resolved.rest, manifest.rest)
      })
    )

    it.effect(
      "a manifest with nothing to resolve round-trips its dependency fields",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ManifestDecodeError | ResolveError, ResolveServices> {
        const manifest = yield* Manifest.decode({ name: "plain", dependencies: { effect: "^4.0.0" } })
        const resolved = yield* manifest.resolve()
        assert.deepStrictEqual(resolved.toRecord(), manifest.toRecord())
      })
    )

    it.effect(
      "a catalog: specifier with no catalog entry fails typed as UnresolvedDependencyError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest, ResolveServices> {
        const error = yield* Effect.flip(Manifest.make({ dependencies: { react: "catalog:" } }).resolve())
        assert.instanceOf(error, UnresolvedDependencyError)
        assert.strictEqual(error.field, "dependencies")
        assert.strictEqual(error.dependency, "react")
        assert.strictEqual(error.specifier, "catalog:")
        assert.strictEqual(error.reason, "CatalogEntryMissing")
      })
    )

    it.effect(
      "a workspace: specifier naming no workspace package fails typed as UnresolvedDependencyError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest, ResolveServices> {
        const error = yield* Effect.flip(Manifest.make({ devDependencies: { "@x/nope": "workspace:*" } }).resolve())
        assert.instanceOf(error, UnresolvedDependencyError)
        assert.strictEqual(error.field, "devDependencies")
        assert.strictEqual(error.dependency, "@x/nope")
        assert.strictEqual(error.specifier, "workspace:*")
        assert.strictEqual(error.reason, "WorkspacePackageMissing")
      })
    )

    it.effect(
      "an alias-form workspace: specifier resolves the TARGET's version into an npm:<target>@<projected> alias",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ResolveError, ResolveServices> {
        const resolved = yield* Manifest.make({
          dependencies: { viz: "workspace:@x/a@*", plot: "workspace:charts@^" },
          devDependencies: { graph: "workspace:@x/b@~", pinned: "workspace:charts@2.0.0" }
        }).resolve()
        assert.deepStrictEqual(resolved.dependencies, {
          viz: "npm:@x/a@1.2.3",
          plot: "npm:charts@^5.0.0"
        })
        assert.deepStrictEqual(resolved.devDependencies, {
          graph: "npm:@x/b@~2.0.0",
          pinned: "npm:charts@2.0.0"
        })
      })
    )

    it.effect(
      "an alias form whose target is missing fails typed naming the TARGET package",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest, ResolveServices> {
        const error = yield* Effect.flip(Manifest.make({ dependencies: { viz: "workspace:@x/nope@*" } }).resolve())
        assert.instanceOf(error, UnresolvedDependencyError)
        assert.strictEqual(error.field, "dependencies")
        assert.strictEqual(error.dependency, "@x/nope")
        assert.strictEqual(error.specifier, "workspace:@x/nope@*")
        assert.strictEqual(error.reason, "WorkspacePackageMissing")
      })
    )

    it.effect(
      "the error union is discriminable via catchTags",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ResolveServices> {
        const outcome = yield* Manifest.make({ dependencies: { react: "catalog:" } })
          .resolve()
          .pipe(
            Effect.catchTags({
              CatalogAssemblyError: (e) => Effect.succeed(`assembly:${e.source}`),
              DependencyResolutionError: (e) => Effect.succeed(`resolution:${e.specifier}`),
              UnresolvedDependencyError: (e) => Effect.succeed(`unresolved:${e.dependency}:${e.reason}`)
            })
          )
        assert.strictEqual(outcome, "unresolved:react:CatalogEntryMissing")
      })
    )
  })

  const assemblyFailure = CatalogAssemblyError.make({
    source: "Manifest",
    path: "pnpm-workspace.yaml",
    cause: new Error("unreadable")
  })
  const FailingResolvers = Layer.mergeAll(
    Layer.sync(CatalogResolver, () => {
      const rangeOf: CatalogResolverShape["rangeOf"] = makeCatalogRangeOf(() => Effect.fail(assemblyFailure))
      return CatalogResolver.of({ rangeOf })
    }),
    Layer.sync(WorkspaceResolver, () => {
      const versionOf: WorkspaceResolverShape["versionOf"] = makeWorkspaceVersionOf(() =>
        Effect.fail(DependencyResolutionError.make({ specifier: "workspace:*", cause: "broken" }))
      )
      return WorkspaceResolver.of({ versionOf })
    })
  )

  layer(FailingResolvers)((it) => {
    it.effect(
      "a CatalogAssemblyError from the resolver passes through typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest, ResolveServices> {
        const error = yield* Effect.flip(Manifest.make({ dependencies: { effect: "catalog:" } }).resolve())
        assert.instanceOf(error, CatalogAssemblyError)
        assert.strictEqual(error, assemblyFailure)
      })
    )

    it.effect(
      "a DependencyResolutionError from the resolver passes through typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Manifest, ResolveServices> {
        const error = yield* Effect.flip(Manifest.make({ dependencies: { "@x/a": "workspace:*" } }).resolve())
        assert.instanceOf(error, DependencyResolutionError)
      })
    )

    it.effect(
      "catchTags discriminates the assembly failure from the unresolved case",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ResolveServices> {
        const outcome = yield* Manifest.make({ dependencies: { effect: "catalog:" } })
          .resolve()
          .pipe(
            Effect.catchTags({
              CatalogAssemblyError: (e) => Effect.succeed(`assembly:${e.source}`),
              DependencyResolutionError: (e) => Effect.succeed(`resolution:${e.specifier}`),
              UnresolvedDependencyError: (e) => Effect.succeed(`unresolved:${e.dependency}`)
            })
          )
        assert.strictEqual(outcome, "assembly:Manifest")
      })
    )
  })
})

describe("Manifest.toRecord", () => {
  it("flattens rest back to the top level alongside the dependency fields", () => {
    const manifest = Manifest.make({
      dependencies: { effect: "^4.0.0" },
      rest: { name: "app", version: "0.1.0" }
    })
    const record = manifest.toRecord()
    assert.isFalse("rest" in record)
    assert.deepStrictEqual(record, { dependencies: { effect: "^4.0.0" }, name: "app", version: "0.1.0" })
  })

  it("a manifest built without rest encodes to just its dependency fields", () => {
    const manifest = Manifest.make({ dependencies: { effect: "^4.0.0" } })
    assert.deepStrictEqual(manifest.toRecord(), { dependencies: { effect: "^4.0.0" } })
  })

  it("a typed field wins over a rest entry smuggling the same key", () => {
    const manifest = Manifest.make({
      dependencies: { effect: "^4.0.0" },
      rest: { dependencies: { shadow: "1.0.0" }, name: "app" }
    })
    assert.deepStrictEqual(manifest.toRecord(), { dependencies: { effect: "^4.0.0" }, name: "app" })
  })
})

describe("UnresolvedDependencyError", () => {
  it("renders a catalog-flavored message from structured fields", () => {
    const error = UnresolvedDependencyError.make({
      field: "dependencies",
      dependency: "react",
      specifier: "catalog:ui",
      reason: "CatalogEntryMissing"
    })
    assert.instanceOf(error, UnresolvedDependencyError)
    assert.strictEqual(error.message, 'No catalog entry for "react" (declared as "catalog:ui" in dependencies)')
  })

  it("renders a workspace-flavored message from structured fields", () => {
    const error = UnresolvedDependencyError.make({
      field: "devDependencies",
      dependency: "@x/nope",
      specifier: "workspace:*",
      reason: "WorkspacePackageMissing"
    })
    assert.strictEqual(
      error.message,
      'No workspace package named "@x/nope" (declared as "workspace:*" in devDependencies)'
    )
  })
})
