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

import { withStatics } from "@beep/schema/SchemaUtils"

import { parseNpm } from "../../src/internal/npm.ts"
import { LockfileFields } from "../../src/internal/shared.ts"
import { defaultRuns } from "../support/fcRuns.ts"

const JsonCodec = S.fromJsonString(S.Unknown).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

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
    const text = yield* JsonCodec.encodeEffect({
      lockfileVersion: 3,
      packages: { "node_modules/effect": { version: sample.version } }
    })
    const parsed = yield* parseNpm(text)
    const reread = yield* JsonCodec.decodeEffect(text)
    const canonical = yield* JsonCodec.encodeEffect(reread)
    const rereadCanonical = yield* JsonCodec.decodeEffect(canonical)
    const rerendered = yield* JsonCodec.encodeEffect(rereadCanonical)
    assert.strictEqual(rerendered, canonical)
    const parsedNpm = yield* parseNpm(canonical)
    assertTrue(LockfileFields.equivalence(parsedNpm, parsed))
    assert.strictEqual(parsed.packages[0]?.version, sample.version)
    assert.strictEqual(parsed.packages[0]?.instanceId, "node_modules/effect")
  }),
  defaultRuns
)
