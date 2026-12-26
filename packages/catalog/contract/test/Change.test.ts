import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { ChangeHow } from "@inventory/catalog-contract/Import/values/Change.value"

import { $I } from "../src/internal/identity.ts"

describe("how a stored change came to stand", () => {
  it.effect(
    "reads the three sentences importChangeRow.how holds, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(ChangeHow).decoding()
      yield* decoding.succeedEffect("AppliedByRule")
      yield* decoding.succeedEffect("AcceptedProposal")
      yield* decoding.succeedEffect("Typed")
      yield* decoding.failEffect("applied by a rule", `Expected ${$I.id("ChangeHow")}`)
    })
  )
})
