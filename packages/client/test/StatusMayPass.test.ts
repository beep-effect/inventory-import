import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { statusMayPass } from "@inventory/client/SayError.rules"
import { StatusMayPass } from "@inventory/client/SayError.schema"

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
