import { assert, it } from "@effect/vitest"
import { assertExitSuccess, assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import type { TwirpFailureKind } from "../../src/internal/twirp.ts"
import {
  TwirpFailure,
  field,
  isRetryable,
  stringField,
  twirpCall,
  twirpFailureFields
} from "../../src/internal/twirp.ts"
import { settle } from "../support/results.ts"

const KINDS: ReadonlyArray<TwirpFailureKind> = ["Transport", "Status", "Malformed"]

// One `Read` RPC over the given client.
const readCall = (http: HttpClient.HttpClient) =>
  twirpCall({
    http,
    baseUrl: "https://example.test/",
    service: "Service",
    method: "Read",
    token: Redacted.make("test"),
    body: {}
  })

// The answer `{` with status 200, which is not JSON.
const malformedBody = (request: HttpClientRequest.HttpClientRequest): HttpClientResponse.HttpClientResponse =>
  HttpClientResponse.fromWeb(request, new Response("{", { status: 200 }))

// A client whose every answer is built by `respond`.
const answering = (
  respond: (request: HttpClientRequest.HttpClientRequest) => HttpClientResponse.HttpClientResponse
): HttpClient.HttpClient => HttpClient.make((request) => Effect.succeed(respond(request)))

// The malformed answer, its reported status replaced by an informational one. The copy keeps only the response's own
// fields, so it is used only where the body is never read.
const informational = answering((request) => request.pipe(malformedBody, Struct.assign({ status: 199 })))

// The malformed answer as it is.
const malformedJson = answering(malformedBody)

it.effect(
  "Twirp field readers handle absent, primitive, snake-case, and empty values",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    assert.isUndefined(field(null, "uploadUrl"))
    assert.isUndefined(field({}, "uploadUrl"))
    assert.strictEqual(field({ upload_url: "snake" }, "uploadUrl"), "snake")
    assert.strictEqual(field({ uploadUrl: "camel", upload_url: "snake" }, "uploadUrl"), "camel")
    assert.strictEqual(field("uploadUrl")({ uploadUrl: null, upload_url: "fallback" }), "fallback")
    assert.strictEqual(stringField("uploadUrl")({ upload_url: "snake" }), "snake")
    assert.isUndefined(stringField({ uploadUrl: "" }, "uploadUrl"))
    assert.isUndefined(stringField({ uploadUrl: 4 }, "uploadUrl"))
    assert.deepStrictEqual(twirpFailureFields({ method: "Read", kind: "Status" }), {
      reason: "Refused",
      detail: "Read"
    })
    assert.deepStrictEqual(twirpFailureFields({ method: "Read", kind: "Transport" }), {
      reason: "Unreachable",
      detail: "Read did not answer with a Twirp body"
    })
    assert.isFalse(isRetryable({ method: "Read", kind: "Status" }))
  })
)

it.effect(
  "Twirp failure schema preserves optional fields and rejects explicit undefined in every structural variant",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const kind of KINDS) {
      for (const failure of [
        { method: "", kind },
        { method: "Read", kind, status: 503, cause: { message: "failure" } }
      ] satisfies ReadonlyArray<TwirpFailure.Encoded>) {
        const decoded = yield* S.decodeEffect(TwirpFailure)(failure)
        assert.deepStrictEqual(decoded, failure)
        const encoded = yield* S.encodeEffect(TwirpFailure)(failure)
        assert.deepStrictEqual(encoded, failure)
      }
      assert.isFalse(
        S.is(TwirpFailure)({ method: "Read", kind, status: undefined }),
        "exact optional keys: an absent status is omitted, never undefined"
      )
      assert.isTrue(
        S.is(TwirpFailure)({ method: "Read", kind, cause: undefined }),
        "cause is S.Unknown, whose domain includes the undefined value itself"
      )
      for (const status of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "503"]) {
        assert.isFalse(S.is(TwirpFailure)({ method: "Read", kind, status }))
      }
    }
    assert.isFalse(S.is(TwirpFailure)({ method: "Read", kind: "Other" }))
    assert.isFalse(S.is(TwirpFailure)({ method: "Read", kind: "status" }), "the kinds are PascalCase")
    assert.isFalse(S.is(TwirpFailure)({ kind: "Status" }))
  })
)

it.effect(
  "Twirp maps malformed JSON and informational statuses without retry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const refused = yield* readCall(informational).pipe(Effect.result)
    assertFailure(refused, {
      method: "Read",
      kind: "Status",
      status: 199
    })
    const malformed = yield* readCall(malformedJson).pipe(Effect.result)
    assertFailure(
      Result.mapError(malformed, (failure) => ({ kind: failure.kind, method: failure.method })),
      { kind: "Malformed", method: "Read" }
    )
  })
)

it.effect(
  "a transport failure retries and returns the recovered body",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const calls = yield* Ref.make(0)
    const http = HttpClient.make((request) =>
      calls.pipe(
        Ref.updateAndGet(Num.increment),
        Effect.flatMap((count) =>
          count === 1
            ? Effect.fail(
                new HttpClientError.HttpClientError({
                  reason: new HttpClientError.TransportError({ request, cause: "disconnected" })
                })
              )
            : Effect.succeed(HttpClientResponse.fromWeb(request, new Response('{"recovered":true}')))
        )
      )
    )
    assert.isTrue(isRetryable({ method: "Read", kind: "Transport" }))
    const exit = yield* readCall(http).pipe(settle(TestClock.adjust("3 seconds")))
    assertExitSuccess(exit, { recovered: true })
    const made = yield* Ref.get(calls)
    assert.strictEqual(made, 2)
  })
)
