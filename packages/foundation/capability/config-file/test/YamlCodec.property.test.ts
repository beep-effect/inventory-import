import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { YamlCodec } from "@beep/config-file/YamlCodec"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const NumberValue = S.Finite.check(S.isBetween({ minimum: -9_007_199_254_740_991, maximum: 9_007_199_254_740_991 }))
const SafeJson: S.Codec<S.Json> = S.suspend((): S.Codec<S.Json> =>
  S.Union([S.Null, S.Boolean, S.String, NumberValue, S.Array(SafeJson), S.Record(S.String, SafeJson)])
)
const JsonWithSafeNumbers = SafeJson.pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

describe("YamlCodec property floor", () => {
  it.effect.prop(
    "decodes encoded representable JSON values without failure and recovers the value",
    [Arbitrary.schema(JsonWithSafeNumbers)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const encoded = yield* YamlCodec.stringify(value)
      const parsed = yield* YamlCodec.parse(encoded)
      const decoded = yield* JsonWithSafeNumbers.decodeUnknownEffect(parsed)
      assert.isTrue(
        JsonWithSafeNumbers.equivalence(decoded, value),
        "the YAML engine decodes integers beyond the safe range as bigint, so numbers stay in it"
      )
    }),
    runs
  )

  it.effect.prop(
    "parse/stringify fidelity and normalization idempotence hold with YAML comments",
    [Arbitrary.schema(JsonWithSafeNumbers)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ConfigCodecError | S.SchemaError> {
      const input = `# leading comment\n${yield* YamlCodec.stringify(value)}\n# trailing comment\n`
      const parsed = yield* YamlCodec.parse(input)
      const formatted = yield* YamlCodec.stringify(parsed)
      const reparsed = yield* YamlCodec.parse(formatted)
      assert.deepStrictEqual(reparsed, parsed)
      const again = yield* YamlCodec.stringify(reparsed)
      assert.strictEqual(again, formatted)
      const value2 = yield* JsonWithSafeNumbers.decodeUnknownEffect(reparsed)
      assert.isTrue(JsonWithSafeNumbers.equivalence(value2, value))
    }),
    runs
  )
})
