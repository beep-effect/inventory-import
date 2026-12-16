/**
 * The tool installer's error keeps its fields, its message and its retry decision through an encode and a decode.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ToolInstallerError } from "@beep/github-actions/ToolInstaller"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const encode = S.encodeEffect(ToolInstallerError)
const decode = S.decodeEffect(ToolInstallerError)
const equivalent = S.toEquivalence(ToolInstallerError)

it.effect.prop(
  "ToolInstallerError decoding an encoded error never fails and preserves its fields and derived behavior",
  [Arbitrary.schema(ToolInstallerError)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* encode(value)
    const decoded = yield* decode(encoded)
    assert.strictEqual(equivalent(decoded, value), true)
    const reencoded = yield* encode(decoded)
    assert.deepStrictEqual(reencoded, encoded)
    assert.strictEqual(decoded.message, value.message)
    assert.strictEqual(decoded.retryable, value.retryable)
  }),
  runs
)
