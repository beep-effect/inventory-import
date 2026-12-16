import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { BlobStoreError, S3Config } from "@beep/github-actions/BlobStore"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("BlobStore property floor", () => {
  roundTrips({ name: "BlobStoreError", schema: BlobStoreError })
  roundTrips({ name: "S3Config", schema: S3Config })
  it.effect.prop(
    "S3Config: round trips preserve absent optional fields and reject explicitly undefined ones",
    [Arbitrary.schema(S3Config)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const required = {
        bucket: value.bucket,
        region: value.region,
        accessKeyId: value.accessKeyId,
        secretAccessKey: value.secretAccessKey
      }
      const encoded = yield* S.encodeEffect(S3Config)(S3Config.make(required))
      const decoded = yield* S.decodeEffect(S3Config)(encoded)
      assert.deepStrictEqual(encoded, required)
      assert.deepStrictEqual(decoded, required)
      A.forEach(["endpoint", "sessionToken", "prefix"], (key) => {
        assert.isFalse(
          S.is(S3Config)({ ...required, [key]: undefined }),
          "exact optional keys: an absent S3Config option is omitted, never undefined"
        )
      })
    }),
    runs
  )
})
