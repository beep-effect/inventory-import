/**
 * The catalog model's `CallAllowance`, answered by whatever takes a call: the words a used-up day and an uncounted
 * call are said in, set once.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import { AllowanceAnswer, AllowanceAnswerKind } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { CatalogModelPurpose } from "@inventory/catalog-domain/Answer/values/CatalogModelPurpose.value"
import type { Role } from "@inventory/kernel/Role"
import { uncountedSentence, usedUpWords } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"

/**
 * One take, as the catalog's model asks for it: whose allowance, for whom, what for, and the id it is sent under.
 *
 * @category models
 */
export type CallTake = {
  readonly organizationId: string
  readonly memberId: string
  readonly role: Role
  readonly purpose: CatalogModelPurpose
  readonly key: string
}

/**
 * Whether a take was taken, as a taker says it: taken, the day used up, or not counted.
 *
 * @category models
 */
export type CallTaker = (call: CallTake) => Effect.Effect<AllowanceAnswerKind>

/**
 * The answer the catalog's model reads for a taker's word, in the sentences the person is told.
 *
 * **Example** (A used-up day names the day's calls)
 *
 * ```ts
 * import { allowanceAnswerOf } from "@inventory/catalog-host/CallAllowance"
 *
 * allowanceAnswerOf("Taken").kind // => "Taken"
 * allowanceAnswerOf("UsedUp").kind // => "UsedUp"
 * ```
 *
 * @category constructors
 */
export const allowanceAnswerOf = (kind: AllowanceAnswerKind): AllowanceAnswer => {
  if (AllowanceAnswerKind.is.Taken(kind)) return AllowanceAnswer.cases.Taken.make({})
  if (AllowanceAnswerKind.is.UsedUp(kind)) {
    return AllowanceAnswer.cases.UsedUp.make({ reason: usedUpWords, dailyCalls: O.some(dailyModelCalls) })
  }
  return AllowanceAnswer.cases.Uncounted.make({ reason: uncountedSentence })
}

/**
 * `CallAllowance` over a taker a host builds: the usage model's `TakeCall` where the two models share a Worker.
 *
 * @category layers
 */
export const callAllowanceVia = <E, R>(
  taker: Effect.Effect<CallTaker, E, R>
): Layer.Layer<Layer.Success<ReturnType<typeof CallAllowance.toLayer>>, E, R> =>
  CallAllowance.toLayer(
    Effect.map(taker, (take) => ({ take: (call: CallTake) => Effect.map(take(call), allowanceAnswerOf) }))
  )
