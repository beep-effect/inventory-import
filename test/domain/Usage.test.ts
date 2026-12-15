/**
 * The rolling window forwarded to storage starts exactly one day before the reservation.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as TestClock from "effect/testing/TestClock"

import { ModelCalls } from "@outside-grade/usage-contract/Allowance/ModelCalls.port"
import { ModelCallsLive } from "@outside-grade/usage-domain/Allowance/ModelCalls.handler"
import { ModelCallStore } from "@outside-grade/usage-domain/Allowance/ModelCallStore.port"
import { CallReservation } from "@outside-grade/usage-domain/Allowance/values/CallReservation.value"

const store = Layer.succeed(
  ModelCallStore,
  ModelCallStore.of({
    reserve: (reservation) =>
      S.encodeEffect(CallReservation)(reservation).pipe(
        Effect.tap((input) =>
          Effect.sync(() =>
            expect(input).toEqual({
              organizationId: "example-works",
              memberId: "editor",
              purpose: "Check",
              at: "2026-12-15T03:30:00.000Z",
              since: "2026-12-14T03:30:00.000Z",
              limit: 40
            })
          )
        ),
        Effect.as(false),
        Effect.catch(Effect.die)
      )
  })
)

layer(ModelCallsLive.pipe(Layer.provide(store)))("model-call allowance", (it) => {
  it.effect(
    "requests a rolling tenant reservation and reports when the store declines it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ModelCalls> {
      yield* TestClock.setTime(1797305400000)
      const calls = yield* ModelCalls
      const reserved = yield* calls.take({ organizationId: "example-works", memberId: "editor", purpose: "Check" })
      expect(reserved).toBe(false)
    })
  )
})
