import { assert, describe, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Comparator, InvalidComparatorError } from "@beep/semver/Comparator"

import { inspect } from "./support/inspect.ts"

describe("Comparator coverage boundaries", () => {
  it.effect(
    "reports position-free errors and rejects invalid codec input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidComparatorError> {
      assert.strictEqual(InvalidComparatorError.make({ input: "bad" }).message, 'Invalid comparator: "bad"')
      const result1 = yield* Effect.result(
        Comparator.FromString.decodeEffect(">=bad").pipe(Effect.mapError(S.isSchemaError))
      )
      assertFailure(result1, true)
      const comparator = yield* Comparator.parse(">=1.2.3")
      assert.strictEqual(inspect(comparator), ">=1.2.3")
    })
  )
})
