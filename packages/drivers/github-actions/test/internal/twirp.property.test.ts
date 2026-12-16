import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { field, stringField } from "../../src/internal/twirp.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
it.effect.prop(
  "Twirp field extraction is faithful under JSON re-encoding and canonical field rendering",
  [Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const body = { signed_upload_url: value }
    const text = yield* UnknownValue.FromJson.encodeEffect(body)
    const decoded = yield* UnknownValue.FromJson.decodeEffect(text)
    const extracted = field(decoded, "signedUploadUrl")
    assert.strictEqual(
      S.toEquivalence(S.Json)(S.decodeUnknownResult(S.Json)(extracted).pipe(Result.getOrThrow), value),
      true
    )
    // A null field reads as absent, so the canonical rendering writes it as `undefined`.
    const canonical = { signedUploadUrl: P.isNull(extracted) ? undefined : extracted }
    assert.deepStrictEqual({ signedUploadUrl: field(canonical, "signedUploadUrl") }, canonical)
  }),
  runs
)
it.effect.prop(
  "Twirp string fields preserve nonempty strings through canonical reformatting",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void> {
    const parsed = stringField({ signed_upload_url: value }, "signedUploadUrl")
    assert.strictEqual(parsed, Str.isEmpty(value) ? undefined : value)
    assert.strictEqual(stringField({ signedUploadUrl: parsed }, "signedUploadUrl"), parsed)
  }),
  runs
)
