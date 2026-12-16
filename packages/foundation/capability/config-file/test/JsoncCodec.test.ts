import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertSome } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { JsoncCodec } from "@beep/config-file/JsoncCodec"
import { JsoncParseError, JsoncStringifyError } from "@beep/jsonc/Jsonc"

describe("JsoncCodec", () => {
  it.effect(
    "parses JSONC with comments and trailing commas",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConfigCodecError> {
      const parsed = yield* JsoncCodec.parse(`{
				// the port to listen on
				"port": 8080,
			}`)
      assert.deepStrictEqual(parsed, { port: 8080 })
    })
  )

  it.effect(
    "wraps a jsonc parse failure as ConfigCodecError with the cause preserved structurally",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const error = yield* JsoncCodec.parse("{ not jsonc").pipe(Effect.asVoid, Effect.flip)
      assert.isTrue(ConfigCodecError.is(error))
      assert.strictEqual(error.codec, "jsonc")
      assert.strictEqual(error.operation, "Parse")
      assert.isDefined(error.cause)
      assert.notStrictEqual(typeof error.cause, "string")
      assert.instanceOf(
        error.cause,
        JsoncParseError,
        "the underlying JsoncParseError survives structurally, not as prose"
      )
    })
  )

  it.effect(
    "round-trips through stringify",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConfigCodecError> {
      const text = yield* JsoncCodec.stringify({ port: 8080 })
      const parsed = yield* JsoncCodec.parse(text)
      assert.deepStrictEqual(parsed, { port: 8080 })
    })
  )

  it.effect(
    "never dies on hostile deeply-nested input: fails through the typed channel",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const depth = 5000
      const hostile = `${Str.repeat(depth)("[")}1${Str.repeat(depth)("]")}`
      const exit = yield* Effect.exit(JsoncCodec.parse(hostile))
      const causeOption = Exit.getCause(exit)
      const failureCause = O.getOrThrow(causeOption)
      assertExitFailure(exit, failureCause)
      assertSome(causeOption, failureCause)
      assert.isTrue(Cause.hasFails(failureCause))
      assert.isFalse(Cause.hasDies(failureCause))
    })
  )

  it.effect(
    "wraps a stringify failure as ConfigCodecError with the cause preserved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const circular: Record<string, unknown> = R.empty<string, unknown>()
      circular.self = circular
      const error = yield* Effect.flip(JsoncCodec.stringify(circular))
      assert.isTrue(ConfigCodecError.is(error))
      assert.strictEqual(error.codec, "jsonc")
      assert.strictEqual(error.operation, "Stringify")
      assert.instanceOf(
        error.cause,
        JsoncStringifyError,
        "a stringified cause has no prototype chain to JsoncStringifyError"
      )
    })
  )
})
