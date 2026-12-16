/**
 * `cappedCount`: a cap left out takes its fallback, a cap from one to the ceiling is kept, and a cap outside it is
 * refused, whether the options are made or decoded.
 *
 * @packageDocumentation
 */

import { cappedCount } from "@beep/schema/Cap"
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

class Options extends S.Opaque<Options, { readonly brand: unique symbol }>()(
  S.Struct({ maxRows: cappedCount(1000, 100, "Most rows read") })
) {}

class LastOptions extends S.Opaque<LastOptions, { readonly brand: unique symbol }>()(
  S.Struct({ maxRows: cappedCount(100, "Most rows read")(1000) })
) {}

describe("cappedCount", () => {
  it("gives an omitted cap its fallback when made, data-first or data-last", () => {
    expect(Options.make({}).maxRows).toBe(100)
    expect(LastOptions.make({}).maxRows).toBe(100)
  })

  it.effect(
    "gives an omitted cap its fallback when decoded, and keeps one inside its bounds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      expect((yield* S.decodeEffect(Options)({})).maxRows).toBe(100)
      expect((yield* S.decodeEffect(Options)({ maxRows: 1 })).maxRows).toBe(1)
      expect((yield* S.decodeEffect(Options)({ maxRows: 1000 })).maxRows).toBe(1000)
    })
  )

  it.effect(
    "refuses a cap of nought, above the ceiling, or not whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Options> {
      for (const maxRows of [0, 1001, 2.5]) {
        const error = yield* Effect.flip(S.decodeEffect(Options)({ maxRows }))
        expect(error._tag).toBe("SchemaError")
      }
    })
  )
})
