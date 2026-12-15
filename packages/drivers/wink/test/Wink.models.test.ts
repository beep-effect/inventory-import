import { describe, it } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Result from "effect/Result"

import { WinkStringArray } from "@beep/wink/WinkModels"

import { fcRuns } from "./support/fcRuns.ts"

describe("Wink models", () => {
  it.effect(
    "decodes string arrays and refuses any other element",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const invalid: unknown = ["sentence", 1]

      assertSuccess(WinkStringArray.decodeResult(["sentence", "tokens"]), ["sentence", "tokens"])
      pipe(WinkStringArray.decodeUnknownResult(invalid), Result.isFailure, assertTrue)
      const samples = yield* Arbitrary.sampleEffect(Arbitrary.schema(WinkStringArray), { count: 32, seed: 0x5eed })
      const everyValid = A.every(samples, WinkStringArray.is)

      assertTrue(everyValid)
    })
  )

  it.prop(
    "generates only valid WinkStringArray values",
    { value: Arbitrary.schema(WinkStringArray) },
    ({ value }) => {
      assertTrue(WinkStringArray.is(value))
    },
    { arbitrary: fcRuns(32) }
  )
})
