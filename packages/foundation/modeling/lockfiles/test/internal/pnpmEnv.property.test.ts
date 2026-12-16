/**
 * Property tests for the internal pnpm environment preamble readers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { ConfigDependencyLock } from "@beep/lockfiles/ConfigDependencyLock"
import { PackageManagerLock } from "@beep/lockfiles/PackageManagerLock"
import type { YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { readPnpmConfigDependencies, readPnpmPackageManager } from "../../src/internal/pnpmEnv.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const sampleArbitrary = Arbitrary.schema(
  S.Struct({
    // literal-case: semantic version strings.
    version: S.Literals(["11.0.0", "12.6.0"]),
    specifier: S.String,
    // literal-case: W3C SRI integrity hashes.
    integrity: S.Literals(["sha512-YWJj", "sha256-ZGVm"])
  })
)

const renderWithSeparator = Effect.fnUntraced(function* (value: unknown): Effect.fn.Return<string, YamlStringifyError> {
  const rendered = yield* Yaml.stringify(value)
  return `${rendered}\n---\n`
})

it.effect.prop(
  "env readers preserve pinned versions, specifiers and integrity through idempotent YAML rendering",
  [sampleArbitrary],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
    const snapshotKey: string = `pnpm@${sample.version}`
    const document = {
      lockfileVersion: 9,
      importers: {
        ".": {
          packageManagerDependencies: { pnpm: { specifier: sample.specifier, version: sample.version } },
          configDependencies: { config: { specifier: sample.specifier, version: sample.version } }
        }
      },
      packages: {
        [snapshotKey]: { resolution: { integrity: sample.integrity } },
        [`config@${sample.version}`]: { resolution: { integrity: sample.integrity } }
      },
      snapshots: R.singleton(snapshotKey, {})
    }
    const text = yield* renderWithSeparator(document)
    const stringified = yield* Yaml.stringify(document)
    const parsed = yield* Yaml.parse(stringified)
    const canonical = yield* renderWithSeparator(parsed)
    assert.strictEqual(canonical, text)
    const parsedAll = yield* Yaml.parseAll(canonical)
    const rerendered = yield* renderWithSeparator(parsedAll[0])
    assert.strictEqual(rerendered, canonical)
    const manager = yield* readPnpmPackageManager(text)
    const configs = yield* readPnpmConfigDependencies(text)
    const canonicalManager = yield* readPnpmPackageManager(canonical)
    assert.deepStrictEqual(canonicalManager, manager)
    const canonicalConfigs = yield* readPnpmConfigDependencies(canonical)
    assert.deepStrictEqual(canonicalConfigs, configs)
    const expected = yield* PackageManagerLock.decodeEffect({
      name: "pnpm",
      version: sample.version,
      specifier: sample.specifier,
      integrity: sample.integrity,
      nativeIntegrity: {}
    })
    assertSome(manager, expected)
    const config = yield* ConfigDependencyLock.decodeEffect({
      name: "config",
      version: sample.version,
      specifier: sample.specifier,
      integrity: sample.integrity
    })
    assertSome(HashMap.get(configs, "config"), config)
  }),
  defaultRuns
)
