import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import {
  CacheKey,
  CacheKeyBadPatternError,
  CacheKeyReadError,
  InvalidDigestLengthError
} from "@beep/github-actions/CacheKey"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

// The cache key through its own codec, both ways.
const CacheKeyCodec = CacheKey.pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

describe("CacheKey property floor", () => {
  roundTrips({ name: "InvalidDigestLengthError", schema: InvalidDigestLengthError })
  roundTrips({ name: "CacheKeyReadError", schema: CacheKeyReadError })
  roundTrips({ name: "CacheKeyBadPatternError", schema: CacheKeyBadPatternError })
  roundTrips({ name: "CacheKey", schema: CacheKey })
})

it.effect.prop(
  "key formatting is idempotent and codec fidelity includes the restore ladder",
  [Arbitrary.schema(CacheKey)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const formatted = value.key
    assert.strictEqual(CacheKey.of(formatted).key, formatted)
    const encoded = yield* CacheKeyCodec.encodeEffect(value)
    const parsed = yield* CacheKeyCodec.decodeEffect(encoded)
    const reencoded = yield* CacheKeyCodec.encodeEffect(parsed)
    const reparsed = yield* CacheKeyCodec.decodeEffect(reencoded)
    assert.strictEqual(parsed.key, formatted)
    assert.deepStrictEqual(parsed.restoreKeys, value.restoreKeys)
    assert.strictEqual(reparsed.key, parsed.key)
    assert.deepStrictEqual(reparsed.restoreKeys, parsed.restoreKeys)
  }),
  runs
)
