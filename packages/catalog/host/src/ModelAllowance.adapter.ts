/**
 * The catalog's allowance port, met by the usage context's gateway. The catalog's model never imports the usage
 * contract; this is the one place the two unions meet.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { ModelAllowanceShape } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import type { CatalogModelPurpose } from "@inventory/catalog-domain/Answer/values/CatalogModelPurpose.value"
import type { CurrentActor } from "@inventory/kernel/Actor"
import { ModelAllowanceGateway, usedUpWords } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { dailyModelCalls } from "@inventory/usage-contract/Allowance/ModelCall.payload"
import { AllowanceAnswer as GatewayAnswer } from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"

/**
 * `ModelAllowance` through the usage context's gateway. A used-up allowance is handed on in the short words an
 * answer begins with (`usedUpWords`), which the catalog's handlers finish ("..., so the rules answered."); calls
 * that could not be counted are handed on with the gateway's whole sentence.
 *
 * @category layers
 */
export const ModelAllowanceViaUsage = Layer.effect(
  ModelAllowance,
  Effect.gen(function* () {
    const gateway = yield* ModelAllowanceGateway

    const take: ModelAllowanceShape["take"] = Effect.fnUntraced(function* (
      purpose: CatalogModelPurpose
    ): Effect.fn.Return<AllowanceAnswer, never, CurrentActor> {
      const call = yield* gateway.take(purpose)
      return GatewayAnswer.match(call, {
        Taken: () => AllowanceAnswer.cases.Taken.make({}),
        UsedUp: () => AllowanceAnswer.cases.UsedUp.make({ reason: usedUpWords, dailyCalls: O.some(dailyModelCalls) }),
        Uncounted: ({ reason }) => AllowanceAnswer.cases.Uncounted.make({ reason })
      })
    })

    return ModelAllowance.of({
      take
    })
  })
)
