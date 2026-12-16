/**
 * Property tests for {@link PnpmEnvLockfile} package manager and config dependency readers.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { ConfigDependencyLock } from "@beep/lockfiles/ConfigDependencyLock"
import { PackageManagerLock } from "@beep/lockfiles/PackageManagerLock"
import { PnpmEnvLockfile } from "@beep/lockfiles/PnpmEnvLockfile"
import type { YamlParseError, YamlStringifyError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { defaultRuns } from "./support/fcRuns.ts"

const sampleArbitrary = Arbitrary.schema(
  S.Struct({
    // literal-case: pnpm semantic version strings.
    version: S.Literals(["11.22.0", "12.6.0"]),
    // literal-case: npm package names and hostile Object.prototype keys.
    name: S.Literals(["@acme/config", "constructor", "__proto__"]),
    // literal-case: npm semver range specifiers.
    specifier: S.Literals(["^1.0.0", "1.2.3"]),
    // literal-case: W3C SRI integrity hashes.
    integrity: S.Literals(["sha512-YWJj", "sha256-ZGVm"])
  })
)

const renderYamlStream = Effect.fnUntraced(function* (
  content: string
): Effect.fn.Return<string, YamlParseError | YamlStringifyError> {
  const docs = yield* Yaml.parseAll(content)
  const rendered = yield* Effect.forEach(docs, (doc) => Yaml.stringify(doc), { concurrency: 1 })
  return A.join(rendered, "---\n")
})

it.effect.prop(
  "env readers preserve recorded pins and checksums through idempotent YAML stream rendering",
  [sampleArbitrary],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
    const snapshotKey: string = `pnpm@${sample.version}`
    const preamble = {
      lockfileVersion: "9.0",
      importers: {
        ".": {
          packageManagerDependencies: { pnpm: { specifier: sample.version, version: sample.version } },
          configDependencies: R.singleton<string, { readonly specifier: string; readonly version: string }>(
            sample.name,
            {
              specifier: sample.specifier,
              version: "1.2.3"
            }
          )
        }
      },
      packages: {
        [snapshotKey]: { resolution: { integrity: sample.integrity } },
        [`${sample.name}@1.2.3`]: { resolution: { integrity: sample.integrity } }
      },
      snapshots: R.singleton(snapshotKey, {})
    }
    const main = { lockfileVersion: "9.0", importers: { ".": {} } }
    const text = `${yield* Yaml.stringify(preamble)}---\n${yield* Yaml.stringify(main)}`
    const canonical = yield* renderYamlStream(text)
    const rerendered = yield* renderYamlStream(canonical)
    assert.strictEqual(rerendered, canonical)
    const manager = yield* PnpmEnvLockfile.packageManager(text)
    const dependencies = yield* PnpmEnvLockfile.configDependencies(text)
    assertSome(
      manager,
      PackageManagerLock.make({
        name: "pnpm",
        specifier: sample.version,
        version: sample.version,
        integrity: sample.integrity,
        nativeIntegrity: {}
      })
    )
    assertSome(
      HashMap.get(dependencies, sample.name),
      ConfigDependencyLock.make({
        name: sample.name,
        specifier: sample.specifier,
        version: "1.2.3",
        integrity: sample.integrity
      })
    )
    const canonicalManager = yield* PnpmEnvLockfile.packageManager(canonical)
    assert.deepStrictEqual(canonicalManager, manager)
    const canonicalDependencies = yield* PnpmEnvLockfile.configDependencies(canonical)
    assert.deepStrictEqual(HashMap.toEntries(canonicalDependencies), HashMap.toEntries(dependencies))
  }),
  defaultRuns
)
