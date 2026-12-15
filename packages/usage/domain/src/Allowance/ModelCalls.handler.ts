/**
 * Apply the rolling allowance before a feature calls a model. Read the clock once so the stored timestamp and cutoff
 * describe the same window.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { ModelCallRequest } from "@outside-grade/usage-contract/Allowance/ModelCalls.port"
import { ModelCalls } from "@outside-grade/usage-contract/Allowance/ModelCalls.port"
import { dailyModelCalls } from "@outside-grade/usage-contract/Allowance/ModelCallsUsedUp.rejection"

import { ModelCallStore } from "./ModelCallStore.port.ts"
import { CallReservation } from "./values/CallReservation.value.ts"

/** Apply the allowance policy to every reservation sent to the store. */
export const ModelCallsLive = Layer.effect(
  ModelCalls,
  Effect.gen(function* () {
    const store = yield* ModelCallStore

    const take = Effect.fn("ModelCalls.take")(function* (request: ModelCallRequest): Effect.fn.Return<boolean> {
      const at = yield* DateTime.now
      return yield* store.reserve(
        CallReservation.make({
          ...request,
          at,
          since: DateTime.subtract(at, { hours: 24 }),
          limit: dailyModelCalls
        })
      )
    })

    return ModelCalls.of({ take })
  })
)
