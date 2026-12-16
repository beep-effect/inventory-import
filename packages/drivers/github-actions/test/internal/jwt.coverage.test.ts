import { assert, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import type { JwtCodecFailure } from "../../src/internal/jwt.ts"
import { JwtPayloadFailure, payloadOf, unsignedJwt } from "../../src/internal/jwt.ts"

/** The payload-codec failure `token` is refused with; a framing failure or a success is none. */
const payloadFailureOf = (token: string): O.Option<JwtCodecFailure> =>
  payloadOf(token).pipe(Result.getFailure, O.filter(JwtPayloadFailure.guards.Payload))

it("JWT rejects invalid JSON and unencodable fixtures, and supports curried framing", () => {
  const failure = payloadOf(`e30.${Base64Url.encode("{")}.unsigned`)
  assertFailure(
    Result.mapError(failure, (error) => error.kind),
    "Payload"
  )
  const curried = Result.getOrThrow(unsignedJwt({ sub: "runner" })({ alg: "none" }))
  assertSuccess(payloadOf(curried), { sub: "runner" })
  assert.isTrue(Result.isFailure(unsignedJwt({}, undefined)), "a payload JSON cannot hold is refused, not framed")
})

it.effect(
  "JWT failure schema preserves conditional causes and plain-object decoding",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const failures: ReadonlyArray<JwtPayloadFailure.Encoded> = [
      { kind: "Segments", detail: "" },
      { kind: "Payload", detail: "codec failure", cause: { code: "invalid" } },
      { kind: "Payload", detail: "", cause: undefined }
    ]
    for (const failure of failures) {
      const decoded = yield* S.decodeEffect(JwtPayloadFailure)(failure)
      assert.deepStrictEqual<unknown>(decoded, failure)
      const value = yield* S.encodeEffect(JwtPayloadFailure)(decoded)
      assert.deepStrictEqual<unknown>(value, failure)
    }
    assert.isFalse(S.is(JwtPayloadFailure)({ kind: "Payload", detail: "missing cause" }))
    assert.isFalse(S.is(JwtPayloadFailure)({ kind: "Other", detail: "invalid kind" }))
    assert.isFalse(S.is(JwtPayloadFailure)({ kind: "Segments" }))
    for (const token of ["bad", "e30.%.unsigned", `e30.${Base64Url.encode("{")}.unsigned`]) {
      const result = payloadOf(token)
      assertFailure(Result.mapError(result, S.is(JwtPayloadFailure)), true)
    }
  })
)

it("JWT keeps codec causes and segment/base64url failure classifications", () => {
  for (const token of ["", "one.two", "one..three", "one.two.three.four"]) {
    assertFailure(
      Result.mapError(payloadOf(token), (error) => error.kind),
      "Segments"
    )
  }
  const invalidBase64 = O.getOrThrow(payloadFailureOf("e30.%.unsigned"))
  assert.deepStrictEqual<unknown>(Result.flip(Base64Url.decodeString("%")), Result.succeed(invalidBase64.cause))
  const invalidJson = O.getOrThrow(payloadFailureOf(`e30.${Base64Url.encode("{")}.unsigned`))
  assert.instanceOf(invalidJson.cause, S.SchemaError)
  assert.strictEqual(invalidJson.detail, "the payload is not base64url JSON")
})
