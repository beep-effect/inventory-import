/**
 * Property tests for the internal npm lockfile parser.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import { parseNpm } from "../../src/internal/npm.ts"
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
  "npm parser fidelity and document rendering idempotence preserve instance identity",
  [sampleArbitrary],
  Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, unknown> {
    const text = yield* UnknownValue.FromJson.encodeEffect({
      lockfileVersion: 3,
      packages: { "node_modules/effect": { version: sample.version } }
    })
    const parsed = yield* parseNpm(text)
    const reread = yield* UnknownValue.FromJson.decodeEffect(text)
    const canonical = yield* UnknownValue.FromJson.encodeEffect(reread)
    const rereadCanonical = yield* UnknownValue.FromJson.decodeEffect(canonical)
    const rerendered = yield* UnknownValue.FromJson.encodeEffect(rereadCanonical)
    assert.strictEqual(rerendered, canonical)
    const parsedNpm = yield* parseNpm(canonical)
    assertTrue(LockfileFields.equivalence(parsedNpm, parsed))
    assert.strictEqual(parsed.packages[0]?.version, sample.version)
    assert.strictEqual(parsed.packages[0]?.instanceId, "node_modules/effect")
  }),
  defaultRuns
)
