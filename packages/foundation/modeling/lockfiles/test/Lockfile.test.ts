/**
 * Comprehensive parser and query tests for {@link Lockfile} across pnpm, npm, yarn, and bun fixtures.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { BunExtension } from "@beep/lockfiles/BunExtension"
import { Lockfile, LockfileParseError } from "@beep/lockfiles/Lockfile"
import type { LockfileFormat } from "@beep/lockfiles/LockfileFormat"
import { filenameFor } from "@beep/lockfiles/LockfileFormat"
import { PnpmCatalogPin, PnpmExtension } from "@beep/lockfiles/PnpmExtension"
import { ResolvedPackage } from "@beep/lockfiles/ResolvedPackage"
import { isUnsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"
import { UnknownValue } from "@beep/schema/Wire"
import * as O from "@beep/utils/Option"

import { corpus, fixture } from "./support/fixtures.ts"

class GatedFixtureError extends S.TaggedError<GatedFixtureError, { readonly brand: unique symbol }>()(
  "GatedFixtureError",
  {
    message: S.String,
    cause: S.Unknown
  }
) {}

const taggedRecord = (input: {
  readonly tag: string
  readonly fields?: Readonly<Record<string, unknown>>
}): Readonly<Record<string, unknown>> => ({
  ...R.singleton("_tag", input.tag),
  ...input.fields
})

const NEGATIVE_FIXTURE_PREFIX = "unsupported-"

const CONFIG_ONLY_FIXTURE_PREFIX = "env-configonly-"

const parseFixture = (input: {
  readonly relative: string
  readonly format: LockfileFormat
  readonly configOnly?: boolean
}) =>
  Lockfile.parse(fixture(input.relative), {
    format: input.format,
    ...O.getSomesStruct({ configOnly: O.fromUndefinedOr(input.configOnly) })
  })

const first = <T>(items: ReadonlyArray<T>): T => O.getOrThrow(A.head(items))

const defined = <T>(value: T | undefined): T => O.getOrThrow(O.fromUndefinedOr(value))

const pnpmExtensionOf = (lockfile: Lockfile): PnpmExtension =>
  O.fromUndefinedOr(lockfile.extension).pipe(O.filter(PnpmExtension.is), O.getOrThrow)

const hasParenthesis = (text: string): boolean => Str.includes("(")(text) || Str.includes(")")(text)

const sortPairs = (pairs: ReadonlyArray<readonly [string, string]>): ReadonlyArray<readonly [string, string]> =>
  A.sort(
    pairs,
    Order.mapInput(Str.Order, ([left, right]: readonly [string, string]) => `${left}\0${right}`)
  )

const rebuiltInstanceIndex = (lockfile: Lockfile) => {
  const index = HashMap.fromIterable(A.map(lockfile.packages, (p) => [p.instanceId, p] as const))
  return { get: (id: string): O.Option<ResolvedPackage> => HashMap.get(index, id) }
}

const positiveFixtureSets = (format: LockfileFormat): ReadonlyArray<string> =>
  A.dedupe(
    A.flatMap(R.keys(corpus), (path) => {
      const [root, fixtureSet] = Str.split(path, "/")
      return root === format && P.isString(fixtureSet) && !Str.startsWith(NEGATIVE_FIXTURE_PREFIX)(fixtureSet)
        ? [fixtureSet]
        : []
    })
  )

const gatedVersion = Effect.fnUntraced(function* (input: {
  readonly relative: string
  readonly format: LockfileFormat
  readonly configOnly: boolean
}): Effect.fn.Return<string, GatedFixtureError> {
  assert.isTrue(
    R.has(corpus, input.relative),
    `${input.relative} is missing: filenameFor names only the primary filename (a set holding npm-shrinkwrap.json fails here), read with the inert .fixture suffix`
  )
  const parsed = yield* parseFixture({
    relative: input.relative,
    format: input.format,
    configOnly: input.configOnly
  }).pipe(
    Effect.mapError(
      (cause) =>
        new GatedFixtureError({
          message: `${input.relative} no longer parses: it may have aged below the gate`,
          cause
        })
    )
  )
  return parsed.lockfileVersion
})

describe("Lockfile.parse", () => {
  describe("pnpm", () => {
    it.effect(
      "v1: normalizes importers, packages, edges and the pnpm extension",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/v1/pnpm-lock.yaml", format: "pnpm" })

        assert.strictEqual(lockfile.format, "pnpm")
        assert.strictEqual(lockfile.lockfileVersion, "9.0")
        assert.strictEqual(lockfile.packages.length, 5)

        const workspaces = lockfile.workspacePackages
        assert.deepStrictEqual(
          A.map(workspaces, (p) => p.name),
          ["packages/core", "packages/utils"]
        )
        assert.isTrue(
          A.every(workspaces, (p) => p.version === "0.0.0"),
          "pnpm workspace rows stay importer-path-keyed at 0.0.0 until withImporterNames renames them"
        )
        assert.isTrue(A.every(workspaces, (p) => p.relativePath === p.name))

        assert.strictEqual(lockfile.packagesNamed("chalk").length, 1)
        const chalk = first(lockfile.packagesNamed("chalk"))
        assert.strictEqual(chalk.version, "5.6.2")
        assert.isFalse(chalk.isWorkspace)
        assert.isTrue(O.exists(O.fromUndefinedOr(chalk.integrity), Str.startsWith("sha512-")))

        const byId = lockfile.packageByInstanceId(chalk.instanceId)
        assertSome(
          O.map(byId, (pkg) => pkg.name),
          "chalk"
        )
        assert.strictEqual(
          (yield* Effect.fromOption(byId)).name,
          "chalk",
          "the instance-id index answers what a scan would, so edge walkers need not rebuild it"
        )

        const unknownIdMiss = lockfile.packageByInstanceId("nope@0.0.0")
        const protoMemberMiss = lockfile.packageByInstanceId("__proto__")
        const constructorMemberMiss = lockfile.packageByInstanceId("constructor")
        assertNone(unknownIdMiss)
        assertNone(protoMemberMiss)
        assertNone(constructorMemberMiss)

        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        const edge = first(lockfile.workspaceDependencies)
        assert.strictEqual(edge.from, "packages/core")
        assert.strictEqual(edge.to, "@test-monorepo/utils")
        assert.strictEqual(edge.depType, "dependencies")
        assert.strictEqual(edge.constraint, "workspace:*")

        const extension = pnpmExtensionOf(lockfile)
        assert.deepStrictEqual(
          R.get(defined(extension.catalogs), "default"),
          O.some({
            chalk: PnpmCatalogPin.make({ specifier: "^5.3.0", version: "5.6.2" })
          })
        )
        assert.deepStrictEqual(extension.overrides, { lodash: "4.17.21" })
        const settings = defined(extension.settings)
        assert.strictEqual(settings.autoInstallPeers, true)
        assert.strictEqual(settings.excludeLinksFromLockfile, false)
      })
    )

    it.effect(
      "v2: carries named catalogs with specifier/version entries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/v2/pnpm-lock.yaml", format: "pnpm" })

        assert.strictEqual(lockfile.format, "pnpm")
        assert.deepStrictEqual(
          A.map(lockfile.workspacePackages, (p) => p.name),
          ["packages/core", "packages/new-pkg", "packages/utils"]
        )

        const edges = lockfile.workspaceDependencies
        assert.deepStrictEqual(
          A.map(edges, (e) => [e.from, e.to]),
          [
            ["packages/core", "@test-monorepo/utils"],
            ["packages/new-pkg", "@test-monorepo/utils"]
          ]
        )

        const silk = yield* Effect.fromOption(R.get(defined(pnpmExtensionOf(lockfile).catalogs), "silk"))
        for (const entry of R.values(silk)) {
          assert.isObject(entry)
          assert.property(entry, "specifier")
          assert.property(entry, "version")
        }

        assert.strictEqual(
          first(lockfile.packagesNamed("fdir")).version,
          "6.5.0",
          "the peer suffix in fdir@6.5.0(picomatch@4.0.4) must not corrupt the name@version split"
        )
        assert.strictEqual(first(lockfile.packagesNamed("@effect/platform")).version, "0.96.0")
        assert.strictEqual(first(lockfile.packagesNamed("@vitest/mocker")).version, "3.2.4")
        assert.isFalse(A.some(lockfile.packages, (p) => hasParenthesis(p.name) || hasParenthesis(p.version)))
      })
    )

    it.effect(
      "v3: parses the minimal modern lockfile",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/v3/pnpm-lock.yaml", format: "pnpm" })

        assert.strictEqual(lockfile.packages.length, 4)
        assert.strictEqual(lockfile.workspacePackages.length, 2)
        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        assert.strictEqual(lockfile.packagesNamed("lodash")[0]?.version, "4.17.23")
        assert.isTrue(PnpmExtension.is(lockfile.extension))
      })
    )
  })

  describe("npm", () => {
    it.effect(
      "v1: resolves workspace links to real names and versions",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/v1/package-lock.json", format: "npm" })

        assert.strictEqual(lockfile.format, "npm")
        assert.strictEqual(lockfile.lockfileVersion, "3")
        assert.strictEqual(lockfile.packages.length, 5)

        const workspaces = lockfile.workspacePackages
        assert.deepStrictEqual(
          A.map(workspaces, (p) => [p.name, p.version, p.relativePath]),
          [
            ["@test-monorepo/core", "1.0.0", "packages/core"],
            ["@test-monorepo/utils", "1.0.0", "packages/utils"]
          ]
        )

        assert.strictEqual(lockfile.packagesNamed("typescript")[0]?.version, "5.9.3")
        assert.isTrue(
          O.exists(O.fromUndefinedOr(lockfile.packagesNamed("chalk")[0]?.integrity), Str.startsWith("sha512-"))
        )

        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        const edge = lockfile.workspaceDependencies[0]
        assert.strictEqual(edge?.from, "@test-monorepo/core")
        assert.strictEqual(edge?.to, "@test-monorepo/utils")
        assert.strictEqual(edge?.constraint, "*")

        assert.isUndefined(lockfile.extension, "npm records no format-specific extension")
      })
    )

    it.effect(
      "v2: handles the three-workspace lockfile",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/v2/package-lock.json", format: "npm" })

        assert.deepStrictEqual(
          A.map(lockfile.workspacePackages, (p) => p.name),
          ["@test-monorepo/core", "@test-monorepo/new-pkg", "@test-monorepo/utils"]
        )
        assert.strictEqual(lockfile.packages.length, 107, "104 registry packages + 3 workspaces")
        assert.deepStrictEqual(
          A.map(lockfile.workspaceDependencies, (e) => [e.from, e.to]),
          [
            ["@test-monorepo/core", "@test-monorepo/utils"],
            ["@test-monorepo/new-pkg", "@test-monorepo/utils"]
          ]
        )
      })
    )
  })

  describe("yarn (Berry)", () => {
    it.effect(
      "v1: identifies soft-link workspaces including the root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "yarn/v1/yarn.lock", format: "yarn" })

        assert.strictEqual(lockfile.format, "yarn")
        assert.strictEqual(lockfile.lockfileVersion, "8")
        assert.strictEqual(lockfile.packages.length, 7)

        const workspaces = lockfile.workspacePackages
        assert.deepStrictEqual(
          A.sort(
            A.map(workspaces, (p) => p.name),
            Str.Order
          ),
          ["@test-monorepo/core", "@test-monorepo/utils", "test-yarn-monorepo"]
        )
        assert.isTrue(A.every(workspaces, (p) => p.version === "0.0.0-use.local"))

        const utils = lockfile.packagesNamed("@test-monorepo/utils")[0]
        assert.strictEqual(
          utils?.relativePath,
          "packages/utils",
          'the compound key "@test-monorepo/utils@workspace:*, ...@workspace:packages/utils" yields the non-* path'
        )

        const chalk = lockfile.packagesNamed("chalk")[0]
        assert.strictEqual(chalk?.version, "5.6.2")
        assert.isTrue(
          O.exists(O.fromUndefinedOr(chalk?.integrity), Str.startsWith("10c0/")),
          "Berry 10c0/<hex> cache checksums validate as an IntegrityHash (the yarn textual form) and are preserved"
        )

        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        const edge = lockfile.workspaceDependencies[0]
        assert.strictEqual(edge?.from, "@test-monorepo/core")
        assert.strictEqual(edge?.to, "@test-monorepo/utils")
        assert.strictEqual(edge?.constraint, "workspace:*")

        assert.isUndefined(lockfile.extension)
      })
    )

    it.effect(
      "v2: extracts edges across three workspaces and strips npm: prefixes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "yarn/v2/yarn.lock", format: "yarn" })

        const workspaceNames = A.sort(
          A.map(lockfile.workspacePackages, (p) => p.name),
          Str.Order
        )
        assert.deepStrictEqual(workspaceNames, [
          "@test-monorepo/core",
          "@test-monorepo/new-pkg",
          "@test-monorepo/utils",
          "test-yarn-monorepo"
        ])

        assert.deepStrictEqual(sortPairs(A.map(lockfile.workspaceDependencies, (e) => [e.from, e.to] as const)), [
          ["@test-monorepo/core", "@test-monorepo/utils"],
          ["@test-monorepo/new-pkg", "@test-monorepo/utils"]
        ])

        assert.isAtLeast(
          lockfile.packagesNamed("typescript").length,
          2,
          "typescript resolves through both @npm: and @patch: descriptors"
        )
      })
    )
  })

  describe("bun", () => {
    it.effect(
      "preserves nested version-scoped npm-style overrides in Bun v3",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const overrides = {
          lodash: "4.17.21",
          "onnxruntime-node@1.30.0": { "adm-zip": "npm:fflate@0.8.3" },
          micromatch: { ".": "^4.0.5", picomatch: { ".": "^2.3.2", nested: "^1.0.0" } }
        }
        const text = yield* UnknownValue.FromJson.encodeEffect({ lockfileVersion: 3, overrides })
        const lockfile = yield* Lockfile.parse(text, { format: "bun" })
        assert.isTrue(BunExtension.is(lockfile.extension))
        if (BunExtension.is(lockfile.extension)) {
          assert.deepStrictEqual(lockfile.extension.overrides, overrides)
        }
      })
    )

    it.effect(
      "rejects a nested override whose leaf is not a dependency specifier",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const text = yield* UnknownValue.FromJson.encodeEffect({
          lockfileVersion: 3,
          overrides: { parent: { child: 42 } }
        })
        const error = yield* Effect.flip(Lockfile.parse(text, { format: "bun" }))
        assert.isTrue(LockfileParseError.is(error))
      })
    )

    it.effect(
      "v1: reads workspaces, package tuples and the bun extension",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/v1/bun.lock", format: "bun" })

        assert.strictEqual(lockfile.format, "bun")
        assert.strictEqual(lockfile.lockfileVersion, "1")
        assert.strictEqual(
          lockfile.packages.length,
          7,
          "2 workspaces + 5 registry tuples; workspace tuples dedupe against the workspaces map"
        )

        const workspaces = lockfile.workspacePackages
        assert.deepStrictEqual(
          A.map(workspaces, (p) => [p.name, p.version, p.relativePath]),
          [
            ["@test-monorepo/core", "1.0.0", "packages/core"],
            ["@test-monorepo/utils", "1.0.0", "packages/utils"]
          ]
        )

        const chalk = first(lockfile.packagesNamed("chalk"))
        assert.strictEqual(chalk.version, "5.6.2")
        assert.isTrue(
          O.exists(O.fromUndefinedOr(chalk.integrity), Str.startsWith("sha512-")),
          "integrity is read at tuple index 3, the pinned bun tuple shape"
        )

        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        const workspaceDep = first(lockfile.workspaceDependencies)
        assert.strictEqual(workspaceDep.from, "@test-monorepo/core")
        assert.strictEqual(workspaceDep.to, "@test-monorepo/utils")

        assert.isTrue(BunExtension.is(lockfile.extension))
        if (BunExtension.is(lockfile.extension)) {
          assert.deepStrictEqual(lockfile.extension.catalog, { react: "^19.0.0", "react-dom": "^19.0.0" })
          assert.isUndefined(lockfile.extension.catalogs)
          assert.isUndefined(lockfile.extension.trustedDependencies)
        }
      })
    )

    it.effect(
      "v2: carries both the default catalog and named catalogs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/v2/bun.lock", format: "bun" })

        assert.deepStrictEqual(
          A.map(lockfile.workspacePackages, (p) => p.name),
          ["@test-monorepo/core", "@test-monorepo/new-pkg", "@test-monorepo/utils"]
        )
        assert.deepStrictEqual(
          A.map(lockfile.workspaceDependencies, (e) => [e.from, e.to]),
          [
            ["@test-monorepo/core", "@test-monorepo/utils"],
            ["@test-monorepo/new-pkg", "@test-monorepo/utils"]
          ]
        )

        assert.isTrue(BunExtension.is(lockfile.extension))
        if (BunExtension.is(lockfile.extension)) {
          assert.deepStrictEqual(lockfile.extension.catalog, {
            react: "^19.1.0",
            "react-dom": "^19.1.0",
            zod: "^3.23.0"
          })
          assert.deepStrictEqual(lockfile.extension.catalogs, { testing: { vitest: "^3.0.0" } })
        }
      })
    )

    it.effect(
      "v3: parses the minimal lockfile",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/v3/bun.lock", format: "bun" })

        assert.strictEqual(lockfile.packages.length, 4)
        assert.strictEqual(lockfile.workspacePackages.length, 2)
        assert.strictEqual(lockfile.workspaceDependencies.length, 1)
        assert.strictEqual(lockfile.packagesNamed("react")[0]?.version, "19.2.4")
      })
    )
  })
})

describe("Lockfile instance surface", () => {
  it.effect(
    "packagesNamed returns every resolved version and [] for unknown names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = yield* parseFixture({ relative: "yarn/v2/yarn.lock", format: "yarn" })
      assert.isAtLeast(lockfile.packagesNamed("typescript").length, 2)
      assert.deepStrictEqual(lockfile.packagesNamed("not-in-the-lockfile"), [])
      assert.strictEqual(
        lockfile.packagesNamed("typescript"),
        lockfile.packagesNamed("typescript"),
        "repeated lookups hit the same lazily built index"
      )
    })
  )

  it.effect(
    "workspacePackages filters on isWorkspace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = yield* parseFixture({ relative: "npm/v1/package-lock.json", format: "npm" })
      assert.strictEqual(lockfile.workspacePackages.length, 2)
      assert.isTrue(A.every(lockfile.workspacePackages, (p) => p.isWorkspace))
    })
  )
})

describe("Lockfile#withImporterNames (seam repair 1)", () => {
  const names = HashMap.fromIterable([
    ["packages/core", "@test-monorepo/core"],
    ["packages/utils", "@test-monorepo/utils"]
  ])

  it.effect(
    "renames pnpm workspace packages and rewrites both edge ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parsed = yield* parseFixture({ relative: "pnpm/v1/pnpm-lock.yaml", format: "pnpm" })
      const lockfile = parsed.withImporterNames(names)

      assert.deepStrictEqual(
        A.map(lockfile.workspacePackages, (p) => [p.name, p.relativePath]),
        [
          ["@test-monorepo/core", "packages/core"],
          ["@test-monorepo/utils", "packages/utils"]
        ]
      )
      assert.isTrue(
        A.every(lockfile.workspacePackages, (p) => p.version === "0.0.0"),
        'versions stay "0.0.0": the map carries names only'
      )

      const edge = lockfile.workspaceDependencies[0]
      assert.strictEqual(edge?.from, "@test-monorepo/core")
      assert.strictEqual(edge?.to, "@test-monorepo/utils")

      assert.strictEqual(lockfile.packagesNamed("chalk")[0]?.version, "5.6.2", "registry packages are untouched")
      assert.isTrue(PnpmExtension.is(lockfile.extension), "the extension is untouched")

      assert.strictEqual(
        lockfile.packagesNamed("@test-monorepo/core").length,
        1,
        "the name index reflects the rewritten names"
      )
      assert.deepStrictEqual(lockfile.packagesNamed("packages/core"), [])

      assert.strictEqual(
        parsed.workspacePackages[0]?.name,
        "packages/core",
        "the original instance is untouched: the rename is pure, not in-place"
      )

      assert.isTrue(A.isReadonlyArrayNonEmpty(parsed.importers))
      assert.deepStrictEqual(
        lockfile.importers,
        parsed.importers,
        "importers are the path-keyed join key, so withImporterNames leaves them untouched"
      )
    })
  )

  it.effect(
    "keeps path names for entries not in the map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parsed = yield* parseFixture({ relative: "pnpm/v2/pnpm-lock.yaml", format: "pnpm" })
      const lockfile = parsed.withImporterNames(names)

      assert.deepStrictEqual(
        A.map(lockfile.workspacePackages, (p) => p.name),
        ["@test-monorepo/core", "packages/new-pkg", "@test-monorepo/utils"]
      )
      assert.deepStrictEqual(
        A.map(lockfile.workspaceDependencies, (e) => [e.from, e.to]),
        [
          ["@test-monorepo/core", "@test-monorepo/utils"],
          ["packages/new-pkg", "@test-monorepo/utils"]
        ],
        "the unmapped importer's edge keeps its path-named end"
      )
    })
  )

  it.effect(
    "leaves non-pnpm lockfiles unaffected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parsed = yield* parseFixture({ relative: "npm/v1/package-lock.json", format: "npm" })
      const lockfile = parsed.withImporterNames(HashMap.fromIterable([["not-a-path", "renamed"]]))

      assert.deepStrictEqual(
        A.map(lockfile.workspacePackages, (p) => p.name),
        A.map(parsed.workspacePackages, (p) => p.name)
      )
      assert.deepStrictEqual(
        A.map(lockfile.workspaceDependencies, (e) => [e.from, e.to]),
        A.map(parsed.workspaceDependencies, (e) => [e.from, e.to])
      )
    })
  )

  it.effect(
    "is a no-op for an empty map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parsed = yield* parseFixture({ relative: "pnpm/v3/pnpm-lock.yaml", format: "pnpm" })
      const lockfile = parsed.withImporterNames(HashMap.empty())
      assert.deepStrictEqual(
        A.map(lockfile.workspacePackages, (p) => p.name),
        A.map(parsed.workspacePackages, (p) => p.name)
      )
    })
  )
})

describe("peer declarations", () => {
  const named = (input: { readonly lockfile: Lockfile; readonly name: string }): ResolvedPackage => {
    const found = input.lockfile.packagesNamed(input.name)
    assert.strictEqual(found.length, 1, `expected exactly one ${input.name}`)
    return first(found)
  }

  describe("pnpm", () => {
    it.effect(
      "carries packages: peerDependencies and peerDependenciesMeta",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/peers/pnpm-lock.yaml", format: "pnpm" })

        const reactDom = named({ lockfile, name: "react-dom" })
        assert.deepStrictEqual(reactDom.peerDependencies, { react: "^18.3.1" })
        assert.deepStrictEqual(reactDom.peerDependenciesMeta, {})

        const reactRedux = named({ lockfile, name: "react-redux" })
        assert.deepStrictEqual(reactRedux.peerDependencies, {
          "@types/react": "^18.2.25 || ^19",
          react: "^18.0 || ^19",
          redux: "^5.0.0"
        })
        assert.deepStrictEqual(reactRedux.peerDependenciesMeta, {
          "@types/react": { optional: true },
          redux: { optional: true }
        })
      })
    )

    it.effect(
      "gives a package declaring no peers empty records, never undefined",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/peers/pnpm-lock.yaml", format: "pnpm" })
        const chalk = named({ lockfile, name: "chalk" })
        assert.deepStrictEqual(chalk.peerDependencies, {})
        assert.deepStrictEqual(chalk.peerDependenciesMeta, {})
        assert.isTrue(
          A.every(lockfile.workspacePackages, (p) => A.isReadonlyArrayEmpty(R.keys(p.peerDependencies))),
          "pnpm records a workspace project's resolved dependencies, never its peer declarations, so rows keep the defaults"
        )
      })
    )
  })

  describe("npm", () => {
    it.effect(
      "carries node_modules entry peers, with optional flags",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/peers/package-lock.json", format: "npm" })

        const reactDom = named({ lockfile, name: "react-dom" })
        assert.deepStrictEqual(reactDom.peerDependencies, { react: "^18.3.1" })
        assert.deepStrictEqual(reactDom.peerDependenciesMeta, {})

        const reactRedux = named({ lockfile, name: "react-redux" })
        assert.strictEqual(reactRedux.peerDependencies.react, "^18.0 || ^19")
        assert.deepStrictEqual(reactRedux.peerDependenciesMeta, {
          "@types/react": { optional: true },
          redux: { optional: true }
        })
      })
    )

    it.effect(
      "carries a workspace package's peers off its resolved path entry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/peers/package-lock.json", format: "npm" })
        const lib = named({ lockfile, name: "@peers/lib" })
        assert.isTrue(lib.isWorkspace)
        assert.deepStrictEqual(lib.peerDependencies, {
          "left-pad": "^1.3.0",
          react: "^18.0.0",
          typescript: "^5.0.0"
        })
        assert.deepStrictEqual(lib.peerDependenciesMeta, {
          "left-pad": { optional: true },
          typescript: { optional: true }
        })
        assert.isUndefined(lib.peerDependenciesMeta.react, "a required peer carries no meta entry at all")
      })
    )
  })

  describe("bun", () => {
    it.effect(
      "normalizes the package tuple's optionalPeers array into meta",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/peers/bun.lock", format: "bun" })

        const reactDom = named({ lockfile, name: "react-dom" })
        assert.deepStrictEqual(reactDom.peerDependencies, { react: "^18.3.1" })
        assert.deepStrictEqual(reactDom.peerDependenciesMeta, {})

        const reactRedux = named({ lockfile, name: "react-redux" })
        assert.strictEqual(reactRedux.peerDependencies.redux, "^5.0.0")
        assert.deepStrictEqual(
          reactRedux.peerDependenciesMeta,
          {
            "@types/react": { optional: true },
            redux: { optional: true }
          },
          'bun\'s optionalPeers: ["@types/react", "redux"] normalizes to the meta shape every other format uses'
        )
      })
    )

    it.effect(
      "normalizes a workspace entry's optionalPeers array into meta",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/peers/bun.lock", format: "bun" })
        const lib = named({ lockfile, name: "@peers/lib" })
        assert.isTrue(lib.isWorkspace)
        assert.deepStrictEqual(lib.peerDependencies, {
          "left-pad": "^1.3.0",
          react: "^18.0.0",
          typescript: "^5.0.0"
        })
        assert.deepStrictEqual(lib.peerDependenciesMeta, {
          "left-pad": { optional: true },
          typescript: { optional: true }
        })
      })
    )
  })

  describe("yarn", () => {
    it.effect(
      "carries entry peers and peerDependenciesMeta",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "yarn/peers/yarn.lock", format: "yarn" })

        const reactDom = named({ lockfile, name: "react-dom" })
        assert.deepStrictEqual(reactDom.peerDependencies, { react: "^18.3.1" })
        assert.deepStrictEqual(reactDom.peerDependenciesMeta, {})

        const lib = named({ lockfile, name: "@peers/lib" })
        assert.isTrue(lib.isWorkspace)
        assert.deepStrictEqual(lib.peerDependencies, {
          "left-pad": "^1.3.0",
          react: "^18.0.0",
          typescript: "^5.0.0"
        })
        assert.deepStrictEqual(lib.peerDependenciesMeta, {
          "left-pad": { optional: true },
          typescript: { optional: true }
        })
      })
    )
  })

  it("defaults every map field to {} at construction", () => {
    const pkg = ResolvedPackage.make({ name: "solo", version: "1.0.0", instanceId: "solo@1.0.0", isWorkspace: false })
    assert.deepStrictEqual(pkg.peerDependencies, {})
    assert.deepStrictEqual(pkg.peerDependenciesMeta, {})
    assert.deepStrictEqual(pkg.resolved, {})
  })
})

describe("instance identity and resolved edges", () => {
  const instance = (input: {
    readonly lockfile: Lockfile
    readonly name: string
    readonly version: string
  }): ResolvedPackage => {
    const found = A.filter(input.lockfile.packagesNamed(input.name), (p) => p.version === input.version)
    assert.strictEqual(found.length, 1, `expected exactly one ${input.name}@${input.version}`)
    const pkg = first(found)
    assertDefined(pkg)
    return pkg
  }

  describe("pnpm", () => {
    it.effect(
      "v9: two peer-resolved variants of one package are two instances",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/variants/pnpm-lock.yaml", format: "pnpm" })

        const variants = lockfile.packagesNamed("react-dom")
        assert.deepStrictEqual(
          A.sort(
            A.map(variants, (p) => p.instanceId),
            Str.Order
          ),
          ["react-dom@18.3.1(react@17.0.2)", "react-dom@18.3.1(react@18.3.1)"],
          "packages: carries one react-dom entry and snapshots: two; rows follow snapshots, where an instance lives"
        )
        assert.isTrue(A.every(variants, (p) => p.version === "18.3.1"))
        assert.isTrue(
          A.every(variants, (p) => p.peerDependencies.react === "^18.3.1"),
          "the peer declaration joins from the per-version packages: entry, so both instances carry it"
        )

        const old = yield* Effect.fromOption(A.findFirst(variants, (p) => Str.includes("(react@17.0.2)")(p.instanceId)))
        const fresh = yield* Effect.fromOption(
          A.findFirst(variants, (p) => Str.includes("(react@18.3.1)")(p.instanceId))
        )
        assert.strictEqual(old.resolved.react, "react@17.0.2", "each variant resolved a different react")
        assert.strictEqual(fresh.resolved.react, "react@18.3.1", "each variant resolved a different react")
        assert.strictEqual(instance({ lockfile, name: "react", version: "17.0.2" }).instanceId, "react@17.0.2")
      })
    )

    it.effect(
      "v9: an importer resolves registry and link: edges to instance ids",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/peers/pnpm-lock.yaml", format: "pnpm" })
        const app = yield* Effect.fromOption(A.head(lockfile.packagesNamed("packages/app")))

        assert.strictEqual(app.instanceId, "packages/app")
        assert.strictEqual(app.resolved["react-dom"], "react-dom@18.3.1(react@17.0.2)")
        assert.strictEqual(
          app.resolved["@peers/lib"],
          "packages/lib",
          "link:../lib normalizes against the importer's path and is emitted only because packages/lib is an instance id"
        )
      })
    )

    it.effect(
      "resolves a link: peer edge, whose identity pnpm spells two different ways",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/linkedpeer/pnpm-lock.yaml", format: "pnpm" })
        const byId = rebuiltInstanceIndex(lockfile)

        const redux = yield* Effect.fromOption(byId.get("react-redux@9.2.0(react@packages+fakereact)"))
        assert.strictEqual(redux.peerDependencies.react, "^18.0 || ^19")
        assert.strictEqual(
          redux.resolved.react,
          "packages/fakereact",
          "the body's root-relative link:packages/fakereact names the importer by path; the mangled key suffix composes to no key, and a dropped edge reads upstream as an unsatisfied peer"
        )
        assert.isTrue((yield* Effect.fromOption(byId.get("packages/fakereact"))).isWorkspace)

        const nested = yield* Effect.fromOption(byId.get("use-sync-external-store@1.6.0(react@packages+fakereact)"))
        assert.strictEqual(
          nested.resolved.react,
          "packages/fakereact",
          "the same edge resolves transitively on the nested consumer"
        )
      })
    )

    it.effect(
      "names a recorded-but-unnameable edge, and only that one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/unnameablelink/pnpm-lock.yaml", format: "pnpm" })
        const redux = yield* Effect.fromOption(A.head(lockfile.packagesNamed("react-redux")))

        assert.strictEqual(
          redux.resolved["@types/use-sync-external-store"],
          "@types/use-sync-external-store@0.0.6",
          "a resolved edge in the same snapshot is unaffected"
        )

        assert.deepStrictEqual(
          redux.unresolvedEdges,
          ["react"],
          "the recorded link:vendor/react-stub edge (the class of this repo's dist/dev/pkg dogfood overrides) is named, or its absence from resolved reads as an unsatisfied peer"
        )
        assert.isUndefined(redux.resolved.react)

        assert.deepStrictEqual(redux.peerDependencies.redux, "^5.0.0")
        assert.isFalse(
          A.contains(redux.unresolvedEdges, "redux"),
          "a declared peer with no recorded edge is absence; a field firing for every unmet peer is a signal nobody reads"
        )
        assert.isFalse(A.contains(redux.unresolvedEdges, "@types/react"))
      })
    )

    it.effect(
      "leaves unresolvedEdges empty when every recorded edge resolves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/linkedpeer/pnpm-lock.yaml", format: "pnpm" })
        assert.isTrue(
          A.every(lockfile.packages, (p) => A.isReadonlyArrayEmpty(p.unresolvedEdges)),
          "the linked-peer fixture's link target is an importer, so nothing there is unnameable"
        )
      })
    )

    it.effect(
      "resolves a workspace: link into a package's publish directory to that importer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    devDependencies:",
            "      '@scope/lib':",
            "        specifier: workspace:*",
            "        version: link:../lib/dist/dev/pkg",
            "  packages/lib: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.strictEqual(
          app?.resolved["@scope/lib"],
          "packages/lib",
          "publishConfig.linkDirectory records the link against the build-output publish directory; unnamed, the workspace is permanently unverifiable downstream on a lockfile pnpm reports clean"
        )
        assert.deepStrictEqual(app?.unresolvedEdges, [])
      })
    )

    it.effect(
      "declines a publish-directory link whose specifier is not workspace:",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    devDependencies:",
            "      '@scope/stub':",
            "        specifier: link:../lib/vendor/stub",
            "        version: link:../lib/vendor/stub",
            "  packages/lib: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.isUndefined(app?.resolved["@scope/stub"])
        assert.deepStrictEqual(
          app?.unresolvedEdges,
          ["@scope/stub"],
          "a hand-written link: may hold a vendored stub with its own identity, so the enclosing importer must not answer for it with the wrong package's peers"
        )
      })
    )

    it.effect(
      "a publish-directory link resolves to the NEAREST enclosing importer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    dependencies:",
            "      '@scope/inner':",
            "        specifier: workspace:*",
            "        version: link:../lib/nested/inner/dist/pkg",
            "      '@scope/nowhere':",
            "        specifier: workspace:*",
            "        version: link:../../elsewhere/dist/pkg",
            "  packages/lib: {}",
            "  packages/lib/nested/inner: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.strictEqual(
          app?.resolved["@scope/inner"],
          "packages/lib/nested/inner",
          "the owner is the longest ancestor importer; the root, an ancestor of every path, is excluded"
        )
        assert.isUndefined(app?.resolved["@scope/nowhere"])
        assert.deepStrictEqual(
          app?.unresolvedEdges,
          ["@scope/nowhere"],
          "a target under no importer stays unnameable, even under workspace:"
        )
      })
    )

    it.effect(
      "emits no edge for a link: target that is not an importer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "packages:",
            "  host@1.0.0: {}",
            "snapshots:",
            "  host@1.0.0:",
            "    dependencies:",
            "      ghost: link:build/output/dir",
            "      phantom: 9.9.9"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const host = lockfile.packagesNamed("host")[0]

        assert.deepStrictEqual(
          host?.resolved,
          {},
          "compose-then-verify emits only matches: neither a link: to a plain directory nor a name@version with no snapshot resolves"
        )
        assert.deepStrictEqual(
          host?.unresolvedEdges,
          ["ghost", "phantom"],
          "both are recorded edges, so both are named rather than dropped"
        )
      })
    )

    it.effect(
      "resolves the alias edges pnpm itself records (real fixture)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/alias/pnpm-lock.yaml", format: "pnpm" })
        const cliui = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@isaacs/cliui")))

        assert.strictEqual(cliui.resolved["string-width-cjs"], "string-width@4.2.3")
        assert.strictEqual(cliui.resolved["strip-ansi-cjs"], "strip-ansi@6.0.1")
        assert.isTrue(
          A.every(lockfile.packages, (p) => A.isReadonlyArrayEmpty(p.unresolvedEdges)),
          "pnpm reports this lockfile clean, so every aliased snapshot and importer edge must resolve"
        )
      })
    )

    it.effect(
      "resolves the publish-directory link pnpm itself records (real fixture)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/publishdir/pnpm-lock.yaml", format: "pnpm" })
        const byId = rebuiltInstanceIndex(lockfile)

        const reactDom = yield* Effect.fromOption(byId.get("react-dom@18.2.0(react@packages+react+dist+pkg)"))
        assert.strictEqual(
          reactDom.resolved.react,
          "packages/react",
          "the importer's publishDirectory: dist/pkg names the specifier-less body edge link:packages/react/dist/pkg"
        )
        const app = lockfile.packagesNamed("packages/app")[0]
        assert.strictEqual(
          app?.resolved.react,
          "packages/react",
          "on the importer path the publishDirectory map answers before the workspace:-gated ancestor walk"
        )
        assert.isTrue(A.every(lockfile.packages, (p) => A.isReadonlyArrayEmpty(p.unresolvedEdges)))
      })
    )

    it.effect(
      "resolves an npm: alias in an importer section by the recorded version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    devDependencies:",
            "      typescript-classic:",
            "        specifier: npm:typescript@^6.0.3",
            "        version: typescript@6.0.3",
            "packages:",
            "  typescript@6.0.3: {}",
            "snapshots:",
            "  typescript@6.0.3: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.strictEqual(
          app?.resolved["typescript-classic"],
          "typescript@6.0.3",
          "the recorded alias version is the referenced instance's key; composing typescript-classic@typescript@6.0.3 matches nothing"
        )
        assert.deepStrictEqual(
          app?.unresolvedEdges,
          [],
          "an unresolved alias edge would be a false fail-closed marker on a lockfile pnpm reports clean"
        )
      })
    )

    it.effect(
      "resolves an npm: alias in a snapshot body, with and without a peer suffix",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "packages:",
            "  host@1.0.0: {}",
            "  typescript@6.0.3: {}",
            "  react-dom@18.3.1: {}",
            "  react@18.3.1: {}",
            "snapshots:",
            "  host@1.0.0:",
            "    dependencies:",
            "      typescript-classic: typescript@6.0.3",
            "      renderer: react-dom@18.3.1(react@18.3.1)",
            "      phantom: 9.9.9",
            "  typescript@6.0.3: {}",
            "  react-dom@18.3.1(react@18.3.1): {}",
            "  react@18.3.1: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const host = lockfile.packagesNamed("host")[0]

        assert.strictEqual(
          host?.resolved["typescript-classic"],
          "typescript@6.0.3",
          "snapshot bodies record aliases as name: realname@realversion with no specifier beside them"
        )
        assert.strictEqual(host?.resolved.renderer, "react-dom@18.3.1(react@18.3.1)")
        assert.deepStrictEqual(
          host?.unresolvedEdges,
          ["phantom"],
          "a plain version like 9.9.9 is never an instance key (ids carry a name), so it stays unresolved"
        )
      })
    )

    it.effect(
      "resolves an aliased importer edge that carries a peer suffix",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    dependencies:",
            "      renderer:",
            "        specifier: npm:react-dom@^18.0.0",
            "        version: react-dom@18.3.1(react@18.3.1)",
            "packages:",
            "  react-dom@18.3.1: {}",
            "  react@18.3.1: {}",
            "snapshots:",
            "  react-dom@18.3.1(react@18.3.1): {}",
            "  react@18.3.1: {}"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.strictEqual(
          app?.resolved.renderer,
          "react-dom@18.3.1(react@18.3.1)",
          "the recorded version names the peer-resolved instance, suffix and all, and that full string is the key"
        )
        assert.deepStrictEqual(app?.unresolvedEdges, [])
      })
    )

    it.effect(
      "resolves a snapshot link: into a declared publishDirectory to its importer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/lib:",
            "    publishDirectory: dist/dev/pkg",
            "packages:",
            "  host@1.0.0: {}",
            "snapshots:",
            "  host@1.0.0:",
            "    dependencies:",
            "      '@scope/lib': link:packages/lib/dist/dev/pkg",
            "      '@scope/stray': link:packages/lib/dist/prod/pkg"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const host = lockfile.packagesNamed("host")[0]

        assert.strictEqual(
          host?.resolved["@scope/lib"],
          "packages/lib",
          "snapshot edges carry no specifier; the declared publishDirectory is exact evidence, not a guess from ancestry"
        )
        assert.deepStrictEqual(
          host?.unresolvedEdges,
          ["@scope/stray"],
          "a link into a directory no importer declares as its publish directory stays unnameable"
        )
      })
    )

    it.effect(
      "reports a link: into the unmodeled ROOT importer's publishDirectory as unresolved",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .:",
            "    publishDirectory: dist/dev/pkg",
            "packages:",
            "  host@1.0.0: {}",
            "snapshots:",
            "  host@1.0.0:",
            "    dependencies:",
            "      '@scope/root': link:dist/dev/pkg"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const host = yield* Effect.fromOption(A.head(lockfile.packagesNamed("host")))

        assert.deepStrictEqual(host.resolved, {})
        assert.deepStrictEqual(
          host.unresolvedEdges,
          ["@scope/root"],
          'pnpm emits no root package instance, so the edge stays unresolved rather than dangling at "."'
        )
        assertNone(lockfile.packageByInstanceId("."))
      })
    )

    it.effect(
      "consults publishDirectory evidence on importer edges before the ancestor walk",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = A.join(
          [
            "lockfileVersion: '9.0'",
            "importers:",
            "  .: {}",
            "  packages/app:",
            "    devDependencies:",
            "      '@scope/lib':",
            "        specifier: link:../lib/dist/dev/pkg",
            "        version: link:../lib/dist/dev/pkg",
            "      '@scope/stub':",
            "        specifier: link:../lib/vendor/stub",
            "        version: link:../lib/vendor/stub",
            "  packages/lib:",
            "    publishDirectory: dist/dev/pkg"
          ],
          "\n"
        )
        const lockfile = yield* Lockfile.parse(content, { format: "pnpm" })
        const app = lockfile.packagesNamed("packages/app")[0]

        assert.strictEqual(
          app?.resolved["@scope/lib"],
          "packages/lib",
          "a declared publishDirectory resolves even under a plain link: specifier the workspace:-gated walk declines"
        )
        assert.deepStrictEqual(
          app?.unresolvedEdges,
          ["@scope/stub"],
          "the sibling target no importer declares stays unnameable"
        )
      })
    )

    it.effect(
      "a v9 lockfile with an empty snapshots map is valid input",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/emptysnapshots/pnpm-lock.yaml", format: "pnpm" })

        const chalk = instance({ lockfile, name: "chalk", version: "5.3.0" })
        assert.strictEqual(
          chalk.instanceId,
          "chalk@5.3.0",
          "the gate is on format version, not snapshots: emptiness; with no snapshots, rows come from packages: unresolved"
        )
        assert.isTrue(O.exists(O.fromUndefinedOr(chalk.integrity), Str.startsWith("sha512-")))

        const app = yield* Effect.fromOption(A.head(lockfile.packagesNamed("packages/app")))
        assert.strictEqual(app.resolved.chalk, "chalk@5.3.0")
      })
    )

    it.effect(
      "answers which version of a peer resolved for a package instance",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "pnpm/peers/pnpm-lock.yaml", format: "pnpm" })
        const byId = rebuiltInstanceIndex(lockfile)

        const app = yield* Effect.fromOption(A.head(lockfile.packagesNamed("packages/app")))
        const reactDomId = yield* Effect.fromOption(R.get(app.resolved, "react-dom"))
        const reactDom = yield* Effect.fromOption(byId.get(reactDomId))
        const wanted = reactDom.peerDependencies.react
        const reactId = yield* Effect.fromOption(R.get(reactDom.resolved, "react"))
        const found = (yield* Effect.fromOption(byId.get(reactId))).version

        assert.strictEqual(wanted, "^18.3.1", "the peer check @effected/workspaces runs, with no format knowledge")
        assert.strictEqual(found, "17.0.2", "the peer is unmet, and provably so")
        assert.isUndefined(reactDom.peerDependenciesMeta.react, "the peer is required")
      })
    )
  })

  describe("npm", () => {
    it.effect(
      "parses an entry nested under a workspace directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/nested/package-lock.json", format: "npm" })

        assert.deepStrictEqual(
          A.sort(
            A.map(lockfile.packagesNamed("react"), (p) => p.version),
            Str.Order
          ),
          ["17.0.2", "18.3.1"],
          "packages/lib/node_modules/react does not start with node_modules/ and must not be dropped"
        )
        assert.strictEqual(
          instance({ lockfile, name: "react", version: "18.3.1" }).instanceId,
          "packages/lib/node_modules/react"
        )

        const lib = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@nested/lib")))
        assert.deepStrictEqual(lib.peerDependencies, { react: "^18.0.0" })
        assert.strictEqual(
          lib.resolved.react,
          "packages/lib/node_modules/react",
          "the workspace resolves the react installed for it, which also satisfies its declared peer"
        )
      })
    )

    it.effect(
      "names a nested entry by its bare package name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/nested/package-lock.json", format: "npm" })
        assert.isTrue(A.every(lockfile.packages, (p) => !Str.includes("node_modules")(p.name)))

        const nested = instance({ lockfile, name: "ms", version: "2.0.0" })
        assert.strictEqual(nested.name, "ms", 'single-prefix stripping would name this entry "debug/node_modules/ms"')
        assert.strictEqual(nested.instanceId, "node_modules/debug/node_modules/ms")
        assert.strictEqual(instance({ lockfile, name: "ms", version: "2.1.3" }).instanceId, "node_modules/ms")
      })
    )

    it.effect(
      "resolves deepest-first, so a shadowed copy wins over the hoisted one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/nested/package-lock.json", format: "npm" })
        const byId = rebuiltInstanceIndex(lockfile)

        const debug = yield* Effect.fromOption(byId.get("node_modules/debug"))
        assert.strictEqual(debug.resolved.ms, "node_modules/debug/node_modules/ms")
        const debugMsId = yield* Effect.fromOption(R.get(debug.resolved, "ms"))
        assert.strictEqual(
          (yield* Effect.fromOption(byId.get(debugMsId))).version,
          "2.0.0",
          "debug's own ms@2.0.0 shadows the hoisted 2.1.3; an outermost-first walk would report 2.1.3"
        )
        assert.strictEqual((yield* Effect.fromOption(byId.get("node_modules/ms"))).version, "2.1.3")

        const lib = yield* Effect.fromOption(byId.get("node_modules/@nested/lib"))
        const libReactId = yield* Effect.fromOption(R.get(lib.resolved, "react"))
        assert.strictEqual(
          (yield* Effect.fromOption(byId.get(libReactId))).version,
          "18.3.1",
          "an independent shadow: the workspace's own react@18.3.1 under its directory beats the hoisted 17.0.2"
        )
        assert.strictEqual((yield* Effect.fromOption(byId.get("node_modules/react"))).version, "17.0.2")
      })
    )

    it.effect(
      "resolves through an intermediate ancestor, not just self-then-root",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/ancestor-walk/package-lock.json", format: "npm" })
        const byId = rebuiltInstanceIndex(lockfile)

        const b = yield* Effect.fromOption(byId.get("node_modules/a/node_modules/b"))
        assert.strictEqual(
          b.resolved.c,
          "node_modules/a/node_modules/c",
          "b has no c of its own and must find a's c at the intermediate level; generated fixtures pass an own-else-root walk"
        )
        const resolvedC = yield* Effect.fromOption(R.get(b.resolved, "c"))
        assert.strictEqual((yield* Effect.fromOption(byId.get(resolvedC))).version, "2.0.0")
        assert.strictEqual(
          (yield* Effect.fromOption(byId.get("node_modules/c"))).version,
          "1.0.0",
          "both candidates exist at different versions, so the walk assertion discriminates"
        )
      })
    )

    it.effect(
      "resolves a workspace link's edges from the workspace directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "npm/peers/package-lock.json", format: "npm" })
        const lib = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@peers/lib")))
        assert.strictEqual(lib.instanceId, "node_modules/@peers/lib")
        assert.strictEqual(lib.resolved.chalk, "node_modules/chalk")
        assert.isUndefined(lib.resolved["left-pad"], "a peer nothing installed is omitted, not invented")
      })
    )

    it.effect(
      "npm and bun: a declaration nothing installed is ABSENCE, not an unresolved edge",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const fixtures: ReadonlyArray<readonly [string, LockfileFormat]> = [
          ["npm/peers/package-lock.json", "npm"],
          ["npm/v2/package-lock.json", "npm"],
          ["bun/peers/bun.lock", "bun"],
          ["bun/v2/bun.lock", "bun"]
        ]
        for (const [relative, format] of fixtures) {
          const lockfile = yield* parseFixture({ relative, format })
          for (const row of lockfile.packages) {
            assert.deepStrictEqual(
              row.unresolvedEdges,
              [],
              `${relative}: ${row.instanceId}: npm/bun sections are declarations, so a name the walk misses is not installed; flagging it would make the fail-closed marker always on`
            )
          }
          for (const redux of lockfile.packagesNamed("react-redux")) {
            assert.strictEqual(redux.peerDependencies.redux, "^5.0.0", relative)
            assert.isUndefined(
              redux.resolved.redux,
              `${relative}: react-redux declares redux, which no lockfile here installs, so the check is non-vacuous`
            )
          }
        }

        const unnameable = yield* parseFixture({ relative: "pnpm/unnameablelink/pnpm-lock.yaml", format: "pnpm" })
        assert.isAbove(
          A.filter(unnameable.packages, (p) => A.isReadonlyArrayNonEmpty(p.unresolvedEdges)).length,
          0,
          "the control fixture must populate unresolvedEdges, or the assertions above prove nothing"
        )
      })
    )
  })

  describe("bun", () => {
    it.effect(
      "keys nested instances by parent path and keeps them distinguishable",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/nested/bun.lock", format: "bun" })

        const reacts = lockfile.packagesNamed("react")
        assert.strictEqual(HashSet.size(HashSet.fromIterable(A.map(reacts, (p) => p.instanceId))), reacts.length)
        assert.strictEqual(
          instance({ lockfile, name: "react", version: "18.3.1" }).instanceId,
          "@nested/lib/react",
          'the parent chain is read off the key space: splitting the two-segment scoped key on "/" would take "@nested"'
        )
        assert.strictEqual(instance({ lockfile, name: "react", version: "17.0.2" }).instanceId, "react")
        assert.strictEqual(
          instance({ lockfile, name: "react", version: "18.3.1" }).name,
          "react",
          "name and version come off tuple[0]; identity comes off the key"
        )

        const lib = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@nested/lib")))
        assert.strictEqual(
          lib.instanceId,
          "@nested/lib",
          "a workspace's instance id is its bare-name packages key, which nested keys prefix themselves with"
        )
        assert.strictEqual(lib.resolved.react, "@nested/lib/react")
        assert.deepStrictEqual(lib.peerDependencies, { react: "^18.0.0" })
      })
    )

    it.effect(
      "resolves deepest-first over the key space",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "bun/nested/bun.lock", format: "bun" })
        const byId = rebuiltInstanceIndex(lockfile)

        const debug = yield* Effect.fromOption(byId.get("debug"))
        assert.strictEqual(
          debug.resolved.ms,
          "debug/ms",
          'debug\'s own ms@2.0.0 at "debug/ms" shadows the hoisted ms@2.1.3; an outermost-first walk reports the hoisted one'
        )
        assert.strictEqual((yield* Effect.fromOption(byId.get("debug/ms"))).version, "2.0.0")
        assert.strictEqual((yield* Effect.fromOption(byId.get("ms"))).version, "2.1.3")
      })
    )
  })

  describe("yarn", () => {
    it.effect(
      "identifies instances by locator and resolves descriptors through the key index",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "yarn/peers/yarn.lock", format: "yarn" })
        const reactDom = instance({ lockfile, name: "react-dom", version: "18.3.1" })
        assert.strictEqual(reactDom.instanceId, "react-dom@npm:18.3.1")
        assert.strictEqual(reactDom.resolved.scheduler, "scheduler@npm:0.23.2")

        const app = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@peers/app")))
        assert.strictEqual(app.instanceId, "@peers/app@workspace:packages/app")
        assert.strictEqual(
          app.resolved["@peers/lib"],
          "@peers/lib@workspace:packages/lib",
          "a workspace dependency resolves to the workspace locator, not the npm one"
        )

        assert.deepStrictEqual(reactDom.peerDependencies, { react: "^18.3.1" })
        assert.isUndefined(
          reactDom.resolved.react,
          "yarn resolves peers virtually and records no satisfying instance; an absent edge is true, a guessed one is not"
        )
      })
    )

    it.effect(
      "resolves a workspace's DEV edges — yarn records them as dependencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lockfile = yield* parseFixture({ relative: "yarn/devdeps/yarn.lock", format: "yarn" })
        const root = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@devdeps/root")))
        assert.strictEqual(root.resolved.chalk, "chalk@npm:5.3.0")
        assert.strictEqual(
          root.resolved.typescript,
          "typescript@npm:5.3.3",
          "Berry writes dev-only typescript and prod-only chalk under one dependencies: map; both edges must resolve"
        )
        const lib = yield* Effect.fromOption(A.head(lockfile.packagesNamed("@devdeps/lib")))
        assert.strictEqual(lib.resolved.chalk, "chalk@npm:5.3.0")
        assert.strictEqual(lib.resolved.typescript, "typescript@npm:5.3.3")
        assert.deepStrictEqual(root.unresolvedEdges, [])
      })
    )
  })
})

describe("peer suffixes on protocol versions", () => {
  const load = () => parseFixture({ relative: "pnpm/filepeer/pnpm-lock.yaml", format: "pnpm" })

  it.effect(
    "splits a file: directory's suffix off its snapshot key, nested chain and all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = yield* load()
      const libs = lockfile.packagesNamed("lib")
      assert.strictEqual(
        libs.length,
        1,
        "the packages: entry is covered by its snapshot, not re-emitted as an orphan under a second identity"
      )
      const lib = first(libs)
      assert.strictEqual(lib.instanceId, "lib@file:vendor/lib(react-dom@18.3.1(react@18.3.1))(react@18.3.1)")
      assert.strictEqual(lib.version, "file:vendor/lib")
      assert.deepStrictEqual(
        lib.peerDependencies,
        { react: "^18.0.0", "react-dom": "^18.0.0" },
        "peer declarations join from the packages: entry keyed by the plain part"
      )
    })
  )

  it.effect(
    "names no instance with a fragment of a peer suffix",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      for (const pkg of (yield* load()).packages) {
        assert.notInclude(
          pkg.name,
          "(",
          `${pkg.instanceId}: pnpm suffixes file: like a registry version; a mis-split names lib@file:vendor/lib(react`
        )
        assert.isFalse(
          Str.endsWith(")")(pkg.version),
          `${pkg.instanceId}: a mis-split leaves a garbled version like 18.3.1) that a peer check reads as unparseable`
        )
      }
    })
  )

  it.effect(
    "splits a file: tarball's suffix the same way",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const tarlibs = (yield* load()).packagesNamed("tarlib")
      assert.strictEqual(tarlibs.length, 1)
      assert.strictEqual(tarlibs[0]?.instanceId, "tarlib@file:vendor/tarlib-1.0.0.tgz(react@18.3.1)")
      assert.strictEqual(tarlibs[0]?.version, "file:vendor/tarlib-1.0.0.tgz")
      assert.deepStrictEqual(tarlibs[0]?.peerDependencies, { react: "^18.0.0" })
    })
  )

  it.effect(
    "reads a parenthesised path the way pnpm's own packages: key does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const parens = (yield* load()).packagesNamed("parenlib")
      assert.strictEqual(parens.length, 1)
      assert.strictEqual(parens[0]?.instanceId, "parenlib@file:vendor/paren(lib)(react@18.3.1)")
      assert.strictEqual(
        parens[0]?.version,
        "file:vendor/paren",
        "pnpm keys packages: as parenlib@file:vendor/paren, taking the whole trailing run of groups; else the entry orphans"
      )
      assert.deepStrictEqual(parens[0]?.peerDependencies, { react: "^18.0.0" })
    })
  )

  it.effect(
    "splits the importer versions likewise, and leaves an unsuffixed link: whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const host = yield* Effect.fromOption((yield* load()).importer("packages/host"))
      const lib = yield* Effect.fromOption(host.dependency("lib"))
      const tarlib = yield* Effect.fromOption(host.dependency("tarlib"))
      const linklib = yield* Effect.fromOption(host.dependency("linklib"))
      const reactDom = yield* Effect.fromOption(host.dependency("react-dom"))
      assert.strictEqual(lib.version, "file:vendor/lib")
      assert.strictEqual(lib.peerSuffix, "(react-dom@18.3.1(react@18.3.1))(react@18.3.1)")
      assert.strictEqual(tarlib.version, "file:vendor/tarlib-1.0.0.tgz")
      assert.strictEqual(tarlib.peerSuffix, "(react@18.3.1)")
      assert.strictEqual(linklib.version, "link:../../vendor/linklib")
      assert.isFalse(
        P.hasProperty(linklib, "peerSuffix"),
        "pnpm does not suffix a link: even when its target declares peers"
      )
      assert.strictEqual(reactDom.version, "18.3.1", "a registry version is unchanged")
      assert.strictEqual(reactDom.peerSuffix, "(react@18.3.1)")
    })
  )

  it.effect(
    "still resolves the host's edges to the suffixed instances",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const host = yield* Effect.fromOption(A.head((yield* load()).packagesNamed("packages/host")))
      assert.strictEqual(host.resolved.lib, "lib@file:vendor/lib(react-dom@18.3.1(react@18.3.1))(react@18.3.1)")
      assert.strictEqual(host.resolved.tarlib, "tarlib@file:vendor/tarlib-1.0.0.tgz(react@18.3.1)")
    })
  )

  const handAuthoredEdges = () =>
    Lockfile.parse(
      A.join(
        [
          "lockfileVersion: '9.0'",
          "importers:",
          "  .:",
          "    dependencies:",
          "      mid:",
          "        specifier: file:vendor/a(b)/mid",
          "        version: file:vendor/a(b)/mid(react@18.3.1)",
          "      scoped:",
          "        specifier: file:../@scope/lib",
          "        version: file:../@scope/lib(react@18.3.1)",
          "      stub:",
          "        specifier: link:vendor/stub(x)",
          "        version: link:vendor/stub(x)",
          "snapshots:",
          "  mid@file:vendor/a(b)/mid(react@18.3.1): {}",
          "  scoped@file:../@scope/lib(react@18.3.1): {}",
          "  '@scope/reg@1.0.0(react@18.3.1)': {}"
        ],
        "\n"
      ),
      { format: "pnpm" }
    )

  it.effect(
    "never splits inside the path: only a TRAILING run of groups is a suffix",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = yield* handAuthoredEdges()
      assert.strictEqual(
        lockfile.packagesNamed("mid")[0]?.version,
        "file:vendor/a(b)/mid",
        "a parenthesis followed by more path is not part of the trailing run"
      )
      const root = yield* Effect.fromOption(lockfile.importer("."))
      const mid = yield* Effect.fromOption(root.dependency("mid"))
      assert.strictEqual(mid.version, "file:vendor/a(b)/mid")
      assert.strictEqual(mid.peerSuffix, "(react@18.3.1)")
    })
  )

  it.effect(
    "splits name from version at the first @, so an @ in the spec stays in the version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const lockfile = yield* handAuthoredEdges()
      assert.strictEqual(lockfile.packagesNamed("scoped")[0]?.version, "file:../@scope/lib")
      assert.strictEqual(lockfile.packagesNamed("@scope/reg")[0]?.version, "1.0.0")
    })
  )

  it.effect(
    "leaves a link: whole, since pnpm never suffixes one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const root = yield* Effect.fromOption((yield* handAuthoredEdges()).importer("."))
      const stub = yield* Effect.fromOption(root.dependency("stub"))
      assert.strictEqual(stub.version, "link:vendor/stub(x)")
      assert.isFalse(P.hasProperty(stub, "peerSuffix"))
    })
  )
})

describe("supported lockfile versions", () => {
  const failure = (input: { readonly relative: string; readonly format: LockfileFormat }) =>
    Effect.flip(Lockfile.parse(fixture(input.relative), { format: input.format }))

  it.effect(
    "narrows the cause through the exported predicate, not by hand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* failure({ relative: "npm/unsupported-v2/package-lock.json", format: "npm" })
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return

      assert.isTrue(
        isUnsupportedLockfileVersion(error.cause),
        "the documented predicate must typecheck and narrow, or a consumer following the docs writes an unchecked cast"
      )
      if (!isUnsupportedLockfileVersion(error.cause)) return
      assert.strictEqual(error.cause.format, "npm")
      assert.strictEqual(error.cause.lockfileVersion, 2)
      assert.strictEqual(error.cause.minimumSupported, 3)
      assert.include(error.cause.message, "lockfileVersion")
    })
  )

  it.effect(
    "the predicate rejects a malformed-input cause, which is the whole point",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const syntax = yield* Effect.flip(Lockfile.parse("{ not json", { format: "npm" }))
      assert.isTrue(LockfileParseError.is(syntax))
      if (!LockfileParseError.is(syntax)) return
      assert.strictEqual(syntax.stage, "Syntax")
      assert.isFalse(
        isUnsupportedLockfileVersion(syntax.cause),
        'the Schema.Defect cause carries whatever the engines throw; telling "too old" from "malformed" needs a NO here'
      )

      const value1 = yield* UnknownValue.FromJson.encodeEffect({ lockfileVersion: 3 })
      const shape = yield* Effect.flip(Lockfile.parse(value1, { format: "npm" }))
      assert.isTrue(LockfileParseError.is(shape))
      if (!LockfileParseError.is(shape)) return
      assert.strictEqual(shape.stage, "Validation")
      assert.isFalse(
        isUnsupportedLockfileVersion(shape.cause),
        "a shape failure shares the validation stage with the version gate, so only the tag tells them apart"
      )
    })
  )

  it("is total and defensive: it is called on genuinely unknown values", () => {
    const cases: ReadonlyArray<readonly [string, unknown]> = [
      ["null", null],
      ["undefined", undefined],
      ["string", "UnsupportedLockfileVersion"],
      ["number", 42],
      ["array", []],
      ["Error", new Error("boom")],
      ["tagged Error", Object.assign(new Error("tagged"), taggedRecord({ tag: "SomethingElse" }))],
      ["other tagged object", taggedRecord({ tag: "SomeOtherError", fields: { format: "npm", minimumSupported: 3 } })]
    ]
    for (const [label, value] of cases) {
      assert.isFalse(
        isUnsupportedLockfileVersion(value),
        `${label}: the predicate narrows an open channel, so it is handed values like this and must not throw`
      )
    }
  })

  it("rejects a NEAR-MISS, not just obviously-wrong values", () => {
    assert.isFalse(
      isUnsupportedLockfileVersion(taggedRecord({ tag: "UnsupportedLockfileVersion" })),
      "the dangerous impostor carries the right tag and nothing else; accepting anything tagged makes the predicate a cast"
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { format: "npm" } }))
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(
        taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { format: "npm", minimumSupported: "3" } })
      )
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(
        taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { minimumSupported: 3 } })
      ),
      "each field is checked independently: missing only format fails on that clause alone"
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(
        taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { format: 42, minimumSupported: 3 } })
      ),
      "each field is checked independently: a wrong-typed format fails on that clause alone"
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(
        Object.create(
          taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { format: "npm", minimumSupported: 3 } })
        )
      ),
      "a tag inherited from the prototype is not this record; the discriminant is read as an own property"
    )
    assert.isFalse(
      isUnsupportedLockfileVersion(
        taggedRecord({ tag: "UnsupportedLockfileVersion", fields: { format: "npm", minimumSupported: 3 } })
      ),
      "a matching tag, format and minimum do not justify narrowing unchecked lockfileVersion and message fields"
    )
    assert.isTrue(
      isUnsupportedLockfileVersion(
        taggedRecord({
          tag: "UnsupportedLockfileVersion",
          fields: {
            format: "npm",
            lockfileVersion: 2,
            minimumSupported: 3,
            message: "…"
          }
        })
      )
    )
  })

  it("rejects missing fields, wrong field types and formats outside the gated domain", () => {
    const valid = taggedRecord({
      tag: "UnsupportedLockfileVersion",
      fields: {
        format: "npm",
        lockfileVersion: 2,
        minimumSupported: 3,
        message: "too old"
      }
    })
    for (const incomplete of [
      { format: "npm", lockfileVersion: 2, minimumSupported: 3, message: "too old" },
      taggedRecord({
        tag: "UnsupportedLockfileVersion",
        fields: { lockfileVersion: 2, minimumSupported: 3, message: "too old" }
      }),
      taggedRecord({
        tag: "UnsupportedLockfileVersion",
        fields: { format: "npm", minimumSupported: 3, message: "too old" }
      }),
      taggedRecord({
        tag: "UnsupportedLockfileVersion",
        fields: { format: "npm", lockfileVersion: 2, message: "too old" }
      }),
      taggedRecord({
        tag: "UnsupportedLockfileVersion",
        fields: { format: "npm", lockfileVersion: 2, minimumSupported: 3 }
      })
    ]) {
      assert.isFalse(isUnsupportedLockfileVersion(incomplete))
    }
    for (const malformed of [
      Struct.assign(valid, { format: "yarn" }),
      Struct.assign(valid, { format: "bun" }),
      Struct.assign(valid, { format: "unknown" }),
      Struct.assign(valid, { format: 3 }),
      Struct.assign(valid, { lockfileVersion: null }),
      Struct.assign(valid, { lockfileVersion: {} }),
      Struct.assign(valid, { lockfileVersion: undefined }),
      Struct.assign(valid, { minimumSupported: "3" }),
      Struct.assign(valid, { message: 3 }),
      Struct.assign(valid, { message: undefined })
    ]) {
      assert.isFalse(isUnsupportedLockfileVersion(malformed))
    }
    assert.isFalse(isUnsupportedLockfileVersion(Object.create(valid)))
  })

  it("accepts complete structural and class causes for both gated formats", () => {
    const npm = taggedRecord({
      tag: "UnsupportedLockfileVersion",
      fields: {
        format: "npm",
        lockfileVersion: 2,
        minimumSupported: 3,
        message: "too old"
      }
    })
    const pnpm = Struct.assign(npm, { format: "pnpm", lockfileVersion: "6.0", minimumSupported: 9 })
    assert.isTrue(isUnsupportedLockfileVersion(npm))
    assert.isTrue(isUnsupportedLockfileVersion(pnpm))
    assert.isTrue(isUnsupportedLockfileVersion(Object.assign(new Error("too old"), npm)))
    assert.isTrue(isUnsupportedLockfileVersion(Object.assign(new Error("too old"), pnpm)))
  })

  it.effect(
    "pnpm: a pre-v9 lockfile fails typed at validation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* failure({ relative: "pnpm/unsupported-v6/pnpm-lock.yaml", format: "pnpm" })
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return
      assert.strictEqual(error.format, "pnpm")
      assert.strictEqual(error.stage, "Validation", "validation, not framing: the document was located")
      const cause = error.cause
      assertTrue(
        isUnsupportedLockfileVersion(cause),
        'the typed cause tells "too old" from "malformed" without parsing prose'
      )
      assert.strictEqual(cause.lockfileVersion, "6.0")
      assert.strictEqual(
        cause.minimumSupported,
        9,
        "the gate is on the lockfile format version, the only version a lockfile records; older input fails typed rather than parsing into a model that cannot answer resolution questions"
      )
    })
  )

  it.effect(
    "npm: a lockfileVersion 2 lockfile fails typed at validation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* failure({ relative: "npm/unsupported-v2/package-lock.json", format: "npm" })
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return
      assert.strictEqual(error.format, "npm")
      assert.strictEqual(error.stage, "Validation")
      const cause = error.cause
      assertTrue(isUnsupportedLockfileVersion(cause))
      assert.strictEqual(cause.lockfileVersion, 2)
      assert.strictEqual(cause.minimumSupported, 3)
    })
  )

  it.effect(
    "npm: a lockfileVersion 1 lockfile fails as TOO OLD, not as malformed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* failure({ relative: "npm/unsupported-v1/package-lock.json", format: "npm" })
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return
      assert.strictEqual(error.format, "npm")
      assert.strictEqual(error.stage, "Validation")
      assert.isTrue(
        isUnsupportedLockfileVersion(error.cause),
        "v1 has no packages object, so a gate after the shape decode would report it malformed like a corrupt file"
      )
      if (!isUnsupportedLockfileVersion(error.cause)) return
      assert.strictEqual(error.cause.lockfileVersion, 1)
      assert.strictEqual(error.cause.minimumSupported, 3)
    })
  )

  it.effect(
    "pnpm: a pre-v9 SINGLE-PROJECT lockfile fails as too old, not as malformed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* failure({ relative: "pnpm/unsupported-v6-single/pnpm-lock.yaml", format: "pnpm" })
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return
      assert.strictEqual(error.format, "pnpm")
      assert.strictEqual(error.stage, "Validation")
      assert.isTrue(
        isUnsupportedLockfileVersion(error.cause),
        "with no importers map the gate must read the version before the shape decode; workspace-shaped unsupported-v6 decodes fine"
      )
      if (!isUnsupportedLockfileVersion(error.cause)) return
      assert.strictEqual(error.cause.lockfileVersion, "6.0")
      assert.strictEqual(error.cause.minimumSupported, 9)
    })
  )

  it.effect(
    "a supported lockfile with a broken shape still fails as MALFORMED",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const error = yield* Effect.flip(Lockfile.parse("lockfileVersion: '9.0'\nimporters: 7\n", { format: "pnpm" }))
      assert.isTrue(LockfileParseError.is(error))
      if (!LockfileParseError.is(error)) return
      assert.strictEqual(error.stage, "Validation")
      assert.isFalse(
        isUnsupportedLockfileVersion(error.cause),
        "reading the version first must not turn a v9 shape failure into a version failure"
      )
    })
  )

  it.effect(
    "the gate is on version, not on emptiness or content",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const empty = yield* Lockfile.parse(fixture("pnpm/emptysnapshots/pnpm-lock.yaml"), { format: "pnpm" })
      assert.isAbove(
        empty.packages.length,
        0,
        "a v9 document with an empty snapshots: map is valid; an emptiness guard would reject it"
      )
      const full = yield* Lockfile.parse(fixture("pnpm/v3/pnpm-lock.yaml"), { format: "pnpm" })
      assert.isAbove(full.packages.length, 0, "the populated v9 twin an emptiness guard would pass")
    })
  )

  it.effect(
    "every non-negative fixture sits at or above its format's gate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const gated = { pnpm: 9, npm: 3 } as const
      const checked: Array<string> = []
      const checkedConfigOnly: Array<string> = []

      for (const [format, minimum] of R.toEntries(gated)) {
        for (const fixtureSet of positiveFixtureSets(format)) {
          const relative = `${format}/${fixtureSet}/${filenameFor(format)}`
          const configOnly = format === "pnpm" && Str.startsWith(CONFIG_ONLY_FIXTURE_PREFIX)(fixtureSet)
          const version = yield* gatedVersion({ relative, format, configOnly })
          assert.isAtLeast(
            Number.parseFloat(version),
            minimum,
            `${relative} sits below the gate: only an unsupported-* set may, and that prefix is the sole exclusion`
          )
          checked.push(relative)
          if (configOnly) checkedConfigOnly.push(relative)
        }
      }

      assert.isAtLeast(
        checked.length,
        12,
        `enumerated too few fixtures; the guard enumerates the corpus so new fixtures are covered, and a mistyped directory must not make it vacuous: ${A.join(checked, ", ")}`
      )
      assert.isAtLeast(
        checkedConfigOnly.length,
        2,
        `marked too few config-only fixtures; only env-configonly-* sets (captured with no root package.json) parse with configOnly: ${A.join(checked, ", ")}`
      )
    })
  )
})
