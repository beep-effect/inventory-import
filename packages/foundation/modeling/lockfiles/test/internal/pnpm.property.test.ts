/**
 * Property tests for the internal pnpm lockfile parser.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { PnpmExtension } from "@beep/lockfiles/PnpmExtension"
import { Yaml } from "@beep/yaml/Yaml"

import { parsePnpm } from "../../src/internal/pnpm.ts"
import { LockfileFields } from "../../src/internal/shared.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const sampleArbitrary = Arbitrary.schema(
  S.Struct({
    // literal-case: semantic version strings.
    version: S.Literals(["1.0.0", "2.3.4", "4.0.0-beta.1"]),
    // literal-case: npm package names are lowercase by registry convention.
    names: S.Array(S.Literals(["effect", "typescript"]))
  })
)

it.effect.prop(
  "pnpm parser fidelity and document rendering idempotence preserve instance identity",
  [sampleArbitrary],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
    const snapshotKey: string = `effect@${sample.version}`
    const text = yield* Yaml.stringify({
      lockfileVersion: 9,
      importers: { ".": {} },
      packages: R.singleton(snapshotKey, {}),
      snapshots: R.singleton(snapshotKey, {}),
      overrides: R.singleton("effect", sample.version)
    })
    const parsed = yield* parsePnpm(text, false)
    const reread = yield* Yaml.parse(text)
    const canonical = yield* Yaml.stringify(reread)
    const rereadCanonical = yield* Yaml.parse(canonical)
    const rerendered = yield* Yaml.stringify(rereadCanonical)
    assert.strictEqual(rerendered, canonical)
    const parsedPnpm = yield* parsePnpm(canonical, false)
    assertTrue(LockfileFields.equivalence(parsedPnpm, parsed))
    assert.strictEqual(parsed.packages[0]?.version, sample.version)
    assert.strictEqual(parsed.packages[0]?.instanceId, `effect@${sample.version}`)
    assert.deepStrictEqual(parsed.extension, PnpmExtension.make({ overrides: R.singleton("effect", sample.version) }))
  }),
  defaultRuns
)
