/**
 * Tests for {@link PnpmEnvLockfile} package manager and config dependency preamble readers.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { ConfigDependencyLock } from "@beep/lockfiles/ConfigDependencyLock"
import { LockfileFramingError, LockfileParseError } from "@beep/lockfiles/Lockfile"
import { PackageManagerLock } from "@beep/lockfiles/PackageManagerLock"
import { PnpmEnvLockfile } from "@beep/lockfiles/PnpmEnvLockfile"
import { isUnsupportedLockfileVersion } from "@beep/lockfiles/UnsupportedLockfileVersion"

import { fixture as readFixture } from "./support/fixtures.ts"

const fixture = (relative: string): string => readFixture(`pnpm/${relative}/pnpm-lock.yaml`)

const PNPM_12_SRI = "sha512-PvaPlRyxEawgS0paFvCy3fDaVqluBBPoHYVdnwtV75JnFHCQKOHNAMQFwsX7e56OxNxGd3yAXQNzwvL/AP0g7A=="
const PNPM_11_SRI = "sha512-qB1MIbmwmksK6/kO9eUn1CYr3aMi0mCCl4y1SQI6xtnK/Jixn/+qXHHbQ4pl9wIk7beNcxEYeGH/lkgNHNyiPA=="
const PLUGIN_0_11_1_SRI =
  "sha512-m35mtvgU4nbE8ZHd4EFqKu5jJeQY0gPUYHzKTno57JT/QeHzM9RRLNQsIcG0npsFYBxJfJ1tC/NH4zEWc2gdxQ=="
const EXE_LINUX_X64_12_SRI =
  "sha512-qFWBneHJAJ73W4whtbaFOL1M/7DBC6ILHXuxc7ZPtEhfPuT1zeZiGrmKHoMAfJA+mcm6xhOFljqVTUS+00Jabw=="

const sri = (seed: string): string => `sha512-${Str.slice(0, 86)(Str.repeat(86)(seed))}==`

const DEFAULT_PM_DEPS = A.join(
  ["    packageManagerDependencies:", "      pnpm:", "        specifier: 12.6.0", "        version: 12.6.0"],
  "\n"
)

const DEFAULT_PNPM_PACKAGE = `  pnpm@12.6.0:\n    resolution: {integrity: ${sri("a")}}`
const DEFAULT_NATIVE_PACKAGE = `  '@pnpm/exe.linux-x64@12.6.0':\n    resolution: {integrity: ${sri("b")}}`
const DEFAULT_PNPM_SNAPSHOT = "  pnpm@12.6.0:\n    optionalDependencies:\n      '@pnpm/exe.linux-x64': 12.6.0"

interface PreambleOptions {
  readonly lockfileVersion?: string
  readonly nativePackage?: string
  readonly omitNativePackage?: boolean
  readonly pmDeps?: string
  readonly pnpmPackage?: string
  readonly omitPnpmPackage?: boolean
  readonly pnpmSnapshot?: string
  readonly omitPnpmSnapshot?: boolean
}

const optionalLine = (input: {
  readonly omit: boolean | undefined
  readonly value: string | undefined
  readonly fallback: string
}): ReadonlyArray<string> => (input.omit === true ? [] : [P.isString(input.value) ? input.value : input.fallback])

const preamble = (options: PreambleOptions): string => {
  const pmDeps = P.isString(options.pmDeps) ? options.pmDeps : DEFAULT_PM_DEPS
  const version = P.isString(options.lockfileVersion) ? options.lockfileVersion : "9.0"
  return A.join(
    [
      "---",
      `lockfileVersion: '${version}'`,
      "importers:",
      "  .:",
      pmDeps,
      "packages:",
      ...optionalLine({ omit: options.omitPnpmPackage, value: options.pnpmPackage, fallback: DEFAULT_PNPM_PACKAGE }),
      ...optionalLine({
        omit: options.omitNativePackage,
        value: options.nativePackage,
        fallback: DEFAULT_NATIVE_PACKAGE
      }),
      "snapshots:",
      "  '@pnpm/exe.linux-x64@12.6.0':\n    optional: true",
      ...optionalLine({
        omit: options.omitPnpmSnapshot,
        value: options.pnpmSnapshot,
        fallback: DEFAULT_PNPM_SNAPSHOT
      }),
      "---",
      "lockfileVersion: '9.0'",
      "importers:",
      "  .: {}",
      ""
    ],
    "\n"
  )
}

const lockOf = Effect.fnUntraced(function* (
  content: string
): Effect.fn.Return<PackageManagerLock, LockfileParseError | LockfileFramingError | Cause.NoSuchElementError> {
  const result = yield* PnpmEnvLockfile.packageManager(content)
  assertSome(
    O.map(result, () => true),
    true
  )
  return yield* Effect.fromOption(result)
})

const validationError = Effect.fnUntraced(function* (
  content: string
): Effect.fn.Return<LockfileParseError, O.Option<PackageManagerLock>> {
  const error = yield* Effect.flip(PnpmEnvLockfile.packageManager(content))
  assert.instanceOf(error, LockfileParseError)
  assert.strictEqual(error.format, "pnpm")
  assert.strictEqual(error.stage, "Validation")
  return error
})

const causeMessage = (error: LockfileParseError): string => (error.cause instanceof Error ? error.cause.message : "")

describe("PnpmEnvLockfile.packageManager reads the package manager pinned in the first-document env preamble", () => {
  describe("real pnpm output", () => {
    it.effect(
      "pnpm 12: pnpm's integrity plus one native per platform, keyed without a version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lock = yield* lockOf(fixture("env-pnpm12"))
        assert.isTrue(PackageManagerLock.is(lock), "a branded S.Opaque record is checked structurally")
        assert.strictEqual(lock.name, "pnpm")
        assert.strictEqual(lock.specifier, "12.6.0")
        assert.strictEqual(lock.version, "12.6.0")
        assert.strictEqual(lock.integrity, PNPM_12_SRI)
        const names = R.keys(lock.nativeIntegrity)
        assert.strictEqual(names.length, 14)
        assert.isTrue(
          R.every(
            lock.nativeIntegrity,
            (_, name) => Str.startsWith("@pnpm/exe.")(name) && !Str.includes("@12.6.0")(name)
          )
        )
        assert.strictEqual(lock.nativeIntegrity["@pnpm/exe.linux-x64"], EXE_LINUX_X64_12_SRI)
      })
    )

    it.effect(
      "pnpm 12 with configDependencies: the specifier keeps its +sha512 suffix verbatim",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lock = yield* lockOf(fixture("env-configdeps"))
        assert.isTrue(Str.startsWith("12.6.0+sha512.3ef68f951cb111ac")(lock.specifier))
        assert.strictEqual(lock.version, "12.6.0")
        assert.strictEqual(lock.integrity, PNPM_12_SRI)
        assert.strictEqual(R.size(lock.nativeIntegrity), 14)
        assert.isFalse(R.has(lock.nativeIntegrity, "@effected/pnpm-plugin-effect"))
      })
    )

    it.effect(
      "pnpm 11: pnpm's integrity and an empty native record (natives hang off @pnpm/exe)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lock = yield* lockOf(fixture("env-pnpm11"))
        assert.strictEqual(lock.specifier, "11.27.1")
        assert.strictEqual(lock.version, "11.27.1")
        assert.strictEqual(lock.integrity, PNPM_11_SRI)
        assert.deepStrictEqual(lock.nativeIntegrity, {})
      })
    )
  })

  describe("no package manager recorded → none", () => {
    it.effect(
      "a single-document lockfile, which a legacy packageManager field writes, has no preamble",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const result = yield* PnpmEnvLockfile.packageManager(fixture("v1"))
        assertNone(result)
      })
    )

    it.effect(
      "a single document is not a preamble even when it declares packageManagerDependencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const onlyPreamble = yield* Effect.fromOption(A.head(Str.split(preamble({}), "\n---\n")))
        assert.include(
          onlyPreamble,
          "packageManagerDependencies",
          "the lone document is a real preamble's content, yet position alone makes a preamble"
        )
        const result = yield* PnpmEnvLockfile.packageManager(onlyPreamble)
        assertNone(result)
      })
    )

    it.effect(
      "a preamble holding only configDependencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const result = yield* PnpmEnvLockfile.packageManager(fixture("multidoc"))
        assertNone(result)
      })
    )

    it.effect(
      "a preamble whose packageManagerDependencies names no pnpm",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const content = preamble({
          pmDeps: A.join(
            [
              "    packageManagerDependencies:",
              "      constructor:",
              "        specifier: 1.0.0",
              "        version: 1.0.0"
            ],
            "\n"
          )
        })
        const result = yield* PnpmEnvLockfile.packageManager(content)
        assertNone(result)
      })
    )

    it.effect(
      "empty content",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const result = yield* PnpmEnvLockfile.packageManager("")
        assertNone(result)
      })
    )
  })

  describe("a recorded package manager the lockfile cannot back fails typed", () => {
    it.effect(
      "control: the unmutated preamble resolves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lock = yield* lockOf(preamble({}))
        assert.strictEqual(lock.integrity, sri("a"))
        assert.deepStrictEqual(lock.nativeIntegrity, { "@pnpm/exe.linux-x64": sri("b") })
      })
    )

    it.effect(
      "the pnpm@<version> packages entry is missing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* validationError(preamble({ omitPnpmPackage: true }))
        assert.include(causeMessage(error), '"pnpm@12.6.0"')
      })
    )

    it.effect(
      "the pnpm@<version> entry records no integrity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* validationError(preamble({ pnpmPackage: "  pnpm@12.6.0:\n    resolution: {tarball: x}" }))
      })
    )

    it.effect(
      "the pnpm integrity is not SRI (the corepack hex form)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* validationError(
          preamble({ pnpmPackage: `  pnpm@12.6.0:\n    resolution: {integrity: sha512.${Str.repeat(64)("ab")}}` })
        )
      })
    )

    it.effect(
      "the pnpm@<version> snapshot is missing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* validationError(preamble({ omitPnpmSnapshot: true }))
        assert.include(causeMessage(error), "snapshots")
      })
    )

    it.effect(
      "a native the snapshot lists has no packages entry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* validationError(preamble({ omitNativePackage: true }))
        assert.include(causeMessage(error), "@pnpm/exe.linux-x64@12.6.0")
      })
    )

    it.effect(
      "an empty recorded version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* validationError(
          preamble({
            pmDeps: A.join(
              ["    packageManagerDependencies:", "      pnpm:", "        specifier: 12.6.0", "        version: ''"],
              "\n"
            )
          })
        )
      })
    )
  })

  describe("malformed input fails typed", () => {
    it.effect(
      "a packageManagerDependencies entry of the wrong shape",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* validationError(preamble({ pmDeps: "    packageManagerDependencies:\n      pnpm: 12.6.0" }))
      })
    )

    it.effect(
      "a preamble that is not a mapping",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* validationError("--- 42\n---\nlockfileVersion: '9.0'\n")
      })
    )

    it.effect(
      "broken YAML fails at stage 'Syntax'",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* Effect.flip(PnpmEnvLockfile.packageManager("importers:\n  - [unclosed\n\tflow"))
        assert.instanceOf(error, LockfileParseError)
        assert.strictEqual(error.stage, "Syntax")
      })
    )

    it.effect(
      "a preamble below the supported lockfile version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* validationError(preamble({ lockfileVersion: "6.0" }))
        assert.isTrue(isUnsupportedLockfileVersion(error.cause))
      })
    )

    it.effect(
      "more than two documents: no position identifies the preamble",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* Effect.flip(PnpmEnvLockfile.packageManager(`${preamble({})}---\nlockfileVersion: '9.0'\n`))
        assert.instanceOf(error, LockfileFramingError)
        assert.strictEqual(error.reason, "UnexpectedDocuments")
        assert.strictEqual(error.documents, 3)
      })
    )
  })

  describe("hostile keys", () => {
    it.effect(
      "a native named __proto__ lands as an own key and pollutes nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const lock = yield* lockOf(
          preamble({
            nativePackage: `  '__proto__@12.6.0':\n    resolution: {integrity: ${sri("c")}}`,
            pnpmSnapshot: "  pnpm@12.6.0:\n    optionalDependencies:\n      __proto__: 12.6.0"
          })
        )
        assert.isTrue(R.has(lock.nativeIntegrity, "__proto__"))
        assert.strictEqual(R.size(lock.nativeIntegrity), 1)
        const empty: Record<string, unknown> = {}
        assert.isTrue(P.isUndefined(empty.integrity))
      })
    )
  })
})

const DEFAULT_CONFIG_IMPORTER = A.join(
  ["    configDependencies:", "      cfg:", "        specifier: 1.0.0", "        version: 1.0.0"],
  "\n"
)

const DEFAULT_CONFIG_PACKAGES = `  cfg@1.0.0:\n    resolution: {integrity: ${sri("d")}}`

const configPreamble = (options: { readonly importer?: string; readonly packages?: string }): string =>
  A.join(
    [
      "---",
      "lockfileVersion: '9.0'",
      "importers:",
      "  .:",
      P.isString(options.importer) ? options.importer : DEFAULT_CONFIG_IMPORTER,
      "packages:",
      P.isString(options.packages) ? options.packages : DEFAULT_CONFIG_PACKAGES,
      "---",
      ""
    ],
    "\n"
  )

const configValidationError = Effect.fnUntraced(function* (
  content: string
): Effect.fn.Return<LockfileParseError, HashMap.HashMap<string, ConfigDependencyLock>> {
  const error = yield* Effect.flip(PnpmEnvLockfile.configDependencies(content))
  assert.instanceOf(error, LockfileParseError)
  assert.strictEqual(error.format, "pnpm")
  assert.strictEqual(error.stage, "Validation")
  return error
})

describe("PnpmEnvLockfile.configDependencies reads the config dependencies the env preamble records", () => {
  describe("real pnpm output", () => {
    for (const major of ["pnpm11", "pnpm12"]) {
      it.effect(
        `${major}, a bare configDependency: the integrity lives only in the preamble`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const locks = yield* PnpmEnvLockfile.configDependencies(fixture(`env-configdeps-${major}`))
          assert.deepStrictEqual(locks.pipe(HashMap.keys, A.fromIterable), ["@effected/pnpm-plugin-effect"])
          const recorded = HashMap.get(locks, "@effected/pnpm-plugin-effect")
          assertSome(
            O.map(recorded, () => true),
            true
          )
          const lock = yield* Effect.fromOption(recorded)
          assert.isTrue(ConfigDependencyLock.is(lock), "a branded S.Opaque record is checked structurally")
          assert.strictEqual(lock.name, "@effected/pnpm-plugin-effect")
          assert.strictEqual(lock.specifier, "0.11.1")
          assert.strictEqual(lock.version, "0.11.1")
          assert.strictEqual(lock.integrity, PLUGIN_0_11_1_SRI)
        })
      )
    }

    for (const major of ["pnpm11", "pnpm12"]) {
      it.effect(
        `${major}, config dependencies only: the preamble reads ahead of an empty main document`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const content = fixture(`env-configonly-${major}`)
          const locks = yield* PnpmEnvLockfile.configDependencies(content)
          assert.deepStrictEqual(locks.pipe(HashMap.keys, A.fromIterable), ["@effected/pnpm-plugin-effect"])
          assertSome(
            locks.pipe(
              HashMap.get("@effected/pnpm-plugin-effect"),
              O.map((lock) => lock.integrity)
            ),
            PLUGIN_0_11_1_SRI
          )
          const noDevEnginesPackageManager = yield* PnpmEnvLockfile.packageManager(content)
          assertNone(noDevEnginesPackageManager)
        })
      )
    }

    it.effect(
      "beside packageManagerDependencies, the package manager is not a config dependency",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies(fixture("env-configdeps"))
        assert.deepStrictEqual(locks.pipe(HashMap.keys, A.fromIterable), ["@effected/pnpm-plugin-effect"])
        assertSome(
          locks.pipe(
            HashMap.get("@effected/pnpm-plugin-effect"),
            O.map((lock) => lock.integrity)
          ),
          PLUGIN_0_11_1_SRI
        )
      })
    )
  })

  describe("no config dependencies recorded → empty", () => {
    it.effect(
      "a single-document lockfile has no preamble",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies(fixture("v1"))
        assert.strictEqual(HashMap.size(locks), 0)
      })
    )

    it.effect(
      "a preamble holding only packageManagerDependencies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies(fixture("env-pnpm12"))
        assert.strictEqual(HashMap.size(locks), 0)
      })
    )

    it.effect(
      "empty content",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies("")
        assert.strictEqual(HashMap.size(locks), 0)
      })
    )
  })

  describe("a recorded config dependency the lockfile cannot back fails typed", () => {
    it.effect(
      "control: the unmutated preamble resolves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies(configPreamble({}))
        assertSome(
          locks.pipe(
            HashMap.get("cfg"),
            O.map((lock) => lock.integrity)
          ),
          sri("d")
        )
      })
    )

    it.effect(
      "the <name>@<version> packages entry is missing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* configValidationError(configPreamble({ packages: "  other@1.0.0: {}" }))
        assert.include(causeMessage(error), '"cfg@1.0.0"')
      })
    )

    it.effect(
      "the entry records no integrity",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* configValidationError(configPreamble({ packages: "  cfg@1.0.0:\n    resolution: {tarball: x}" }))
      })
    )

    it.effect(
      "the integrity is not SRI",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* configValidationError(
          configPreamble({ packages: `  cfg@1.0.0:\n    resolution: {integrity: sha512.${Str.repeat(64)("ab")}}` })
        )
      })
    )

    it.effect(
      "an empty recorded version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* configValidationError(
          configPreamble({
            importer: A.join(
              ["    configDependencies:", "      cfg:", "        specifier: 1.0.0", "        version: ''"],
              "\n"
            )
          })
        )
        assert.include(causeMessage(error), "empty version")
      })
    )

    it.effect(
      "an entry of the wrong shape",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        yield* configValidationError(configPreamble({ importer: "    configDependencies:\n      cfg: 1.0.0" }))
      })
    )

    it.effect(
      "more than two documents fails through the framing channel",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const error = yield* Effect.flip(
          PnpmEnvLockfile.configDependencies(
            `${configPreamble({})}lockfileVersion: '9.0'\n---\nlockfileVersion: '9.0'\n`
          )
        )
        assert.instanceOf(error, LockfileFramingError)
        assert.strictEqual(error.reason, "UnexpectedDocuments")
      })
    )
  })

  describe("hostile keys", () => {
    it.effect(
      "a config dependency named __proto__ is an ordinary entry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const locks = yield* PnpmEnvLockfile.configDependencies(
          configPreamble({
            importer: A.join(
              ["    configDependencies:", "      __proto__:", "        specifier: 1.0.0", "        version: 1.0.0"],
              "\n"
            ),
            packages: `  '__proto__@1.0.0':\n    resolution: {integrity: ${sri("e")}}`
          })
        )
        assertSome(
          locks.pipe(
            HashMap.get("__proto__"),
            O.map((lock) => lock.integrity)
          ),
          sri("e")
        )
        assert.strictEqual(HashMap.size(locks), 1)
      })
    )
  })
})
