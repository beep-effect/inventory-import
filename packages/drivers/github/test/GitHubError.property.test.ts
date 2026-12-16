import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import {
  GitHubError,
  GitHubErrorKind,
  GitHubValidationCode,
  GitHubValidationEntry,
  readRateLimitHeaders
} from "@beep/github/GitHubError"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { headerString } from "../src/internal/headers.ts"
import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

describe("GitHubError property floor", () => {
  roundTrips({ name: "GitHubErrorKind", schema: GitHubErrorKind })
  roundTrips({ name: "GitHubValidationCode", schema: GitHubValidationCode })
  roundTrips({ name: "GitHubValidationEntry", schema: GitHubValidationEntry })
  roundTrips({ name: "GitHubError", schema: GitHubError })
})

class GitHubErrorPropertyThrown extends S.Opaque<GitHubErrorPropertyThrown, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literals([401, 403, 404, 409, 422, 429, 500]),
    message: S.String,
    response: S.Struct({ data: S.Struct({ errors: S.Array(GitHubValidationEntry) }) })
  }).pipe(
    $I.annotate("GitHubErrorPropertyThrown", { description: "A throwable shaped as octokit's REST failures are." })
  )
) {}

const GitHubErrorPropertyThrownJson = S.fromJsonString(GitHubErrorPropertyThrown).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

describe("GitHubError classification properties", () => {
  it.effect.prop(
    "classification survives JSON serialization and reason normalization is idempotent",
    [Arbitrary.schema(GitHubErrorPropertyThrown)],
    Effect.fnUntraced(function* ([input]): Effect.fn.Return<void, S.SchemaError> {
      const parsed = GitHubError.fromOctokit("operation", input, 0)
      const errors = P.isUndefined(parsed.validation) ? [] : parsed.validation
      const canonical = GitHubErrorPropertyThrown.make(
        Struct.assign(input, { message: parsed.reason, response: { data: { errors } } })
      )
      const text = yield* GitHubErrorPropertyThrownJson.encodeEffect(canonical)
      const fromJson = yield* GitHubErrorPropertyThrownJson.decodeEffect(text)
      const reparsed = GitHubError.fromOctokit("operation", fromJson, 0)
      assert.strictEqual(reparsed.kind, parsed.kind)
      assert.strictEqual(reparsed.reason, parsed.reason)
      assert.deepStrictEqual(reparsed.validation, parsed.validation)
      const normalized = GitHubError.fromOctokit("operation", Struct.assign(input, { message: parsed.reason }), 0)
      assert.strictEqual(normalized.reason, parsed.reason)
      assert.strictEqual(normalized.message, parsed.message)
    }),
    runs
  )
})

class GitHubErrorPropertyRateHeaders extends S.Opaque<
  GitHubErrorPropertyRateHeaders,
  { readonly brand: unique symbol }
>()(
  S.Struct({ remaining: S.Int, limit: S.Int, resetEpochSeconds: S.Int }).pipe(
    $I.annotate("GitHubErrorPropertyRateHeaders", { description: "The three numbers of a rate-limit header triple." })
  )
) {}

const HeaderTextJson = S.fromJsonString(S.Record(S.String, S.String)).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

const RATE_HEADER_NAMES = ["x-ratelimit-remaining", "x-ratelimit-limit", "x-ratelimit-reset"]

describe("rate-limit header properties", () => {
  it.effect.prop(
    "rate headers retain all numbers through canonical rendering and JSON serialization",
    [Arbitrary.schema(GitHubErrorPropertyRateHeaders)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const headers = {
        "x-ratelimit-remaining": String(value.remaining),
        "x-ratelimit-limit": String(value.limit),
        "x-ratelimit-reset": String(value.resetEpochSeconds)
      }
      const parsed = O.getOrThrow(readRateLimitHeaders(headers))
      const canonical = {
        "x-ratelimit-remaining": String(parsed.remaining),
        "x-ratelimit-limit": String(parsed.limit),
        "x-ratelimit-reset": String(parsed.resetEpochSeconds)
      }
      const text = yield* HeaderTextJson.encodeEffect(canonical)
      const decodedHeaders = yield* HeaderTextJson.decodeEffect(text)
      assertSome(readRateLimitHeaders(decodedHeaders), parsed)
      assert.strictEqual(parsed.remaining, value.remaining)
      assert.strictEqual(parsed.limit, value.limit)
      assert.strictEqual(parsed.resetEpochSeconds, value.resetEpochSeconds)
      assertSome(readRateLimitHeaders(canonical), parsed)
      for (const key of RATE_HEADER_NAMES) {
        const rendered = headerString(headers, key)
        assert.strictEqual(headerString(R.singleton(key, rendered), key), rendered)
        assert.strictEqual(headerString(decodedHeaders, key), rendered)
      }
    }),
    runs
  )
})
