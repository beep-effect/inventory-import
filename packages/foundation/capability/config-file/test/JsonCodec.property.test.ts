import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const equivalent = S.toEquivalence(S.Json)
const JsonText = S.fromJsonString(S.Json).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

describe("JsonCodec properties", () => {
  it.effect.prop(
    "parse(stringify(x)) recovers every JSON value without failure",
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const encoded = yield* JsonCodec.stringify(value)
      const parsed = yield* JsonCodec.parse(encoded)
      const decoded = yield* S.decodeUnknownEffect(S.Json)(parsed)
      assert.isTrue(equivalent(decoded, value))
    }),
    runs
  )

  it.effect.prop(
    "normalization is idempotent and parse/stringify preserves the parsed document",
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const input = yield* JsonText.encodeEffect(value)
      const parsed = yield* JsonCodec.parse(input)
      const formatted = yield* JsonCodec.stringify(parsed)
      const reparsed = yield* JsonCodec.parse(formatted)
      assert.deepStrictEqual(reparsed, parsed)
      const again = yield* JsonCodec.stringify(reparsed)
      assert.strictEqual(again, formatted)
    }),
    runs
  )
})
