import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { httpStatusKind, statusMayPass } from "@inventory/client/SayError.rules"
import { HttpStatusKind, StatusMayPass } from "@inventory/client/SayError.schema"

describe("a status that may pass on a later attempt", () => {
  it.effect(
    "reads too many requests and a server's failure, and refuses every other status",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(StatusMayPass).decoding()
      yield* decoding.succeedEffect(429)
      yield* decoding.succeedEffect(500)
      yield* decoding.succeedEffect(503)
      yield* decoding.failEffect(404, "Expected a value greater than or equal to 500")
    })
  )

  it("asks again only for those", () => {
    expect(A.map([400, 404, 428, 429, 499, 500, 502], statusMayPass)).toEqual([
      false,
      false,
      false,
      true,
      false,
      true,
      true
    ])
  })
})

describe("what an HTTP status says", () => {
  it.effect(
    "is one of three words, each written as itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(HttpStatusKind)
      asserts.arbitrary().verifyGeneration()
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("TooMany")
      yield* decoding.succeedEffect("ServerFailed")
      yield* decoding.succeedEffect("Other")
      yield* decoding.failEffect("server", "Expected @inventory/client/SayError/HttpStatusKind")
      const encoding = asserts.encoding()
      yield* encoding.succeedEffect("ServerFailed")
    })
  )

  it("reads 429 as too many, from 500 as the server's failure, and every other status as other", () => {
    expect(A.map([200, 401, 404, 428, 429, 430, 499, 500, 503, 599], httpStatusKind)).toEqual([
      "Other",
      "Other",
      "Other",
      "Other",
      "TooMany",
      "Other",
      "Other",
      "ServerFailed",
      "ServerFailed",
      "ServerFailed"
    ])
  })
})
