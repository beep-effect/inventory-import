/**
 * The day's allowance of model calls, as the catalog needs it: one call taken before a model is asked. The allowance
 * is the usage context's to keep; the host translates (`ModelAllowanceViaUsage`), so nothing here knows how many
 * calls a day there are or where they are counted.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import { CurrentActor } from "@inventory/kernel/Actor"

import { AllowanceAnswer } from "./values/AllowanceAnswer.value.ts"
import { CatalogModelPurpose } from "./values/CatalogModelPurpose.value.ts"

/**
 * The words a twin says when its calls are used.
 *
 * @category constants
 */
export const memoryUsedUpWords = "The day's AI calls are used"

/**
 * What the allowance does: take one call for a purpose.
 *
 * @category services
 */
export interface ModelAllowanceShape {
  /** Takes one call from the actor's organization's allowance, or says the day's calls are used. */
  readonly take: (purpose: CatalogModelPurpose) => Effect.Effect<AllowanceAnswer, never, CurrentActor>
}

/**
 * One call from the actor's organization's allowance, taken before a model is asked, so a call that fails still
 * counts. When the day's calls are used the feature's rules answer and say so.
 *
 * @category services
 */
export class ModelAllowance extends Context.Service<ModelAllowance, ModelAllowanceShape>()(
  "@inventory/catalog-domain/Answer/ModelAllowance.port/ModelAllowance"
) {
  /** A twin holding `left` calls for everyone: each take uses one, and after the last every take is `usedUp`. */
  static readonly memory = (left: number): Layer.Layer<ModelAllowance> =>
    Layer.effect(
      ModelAllowance,
      Effect.gen(function* () {
        const calls = yield* Ref.make(left)

        const take: ModelAllowanceShape["take"] = Effect.fnUntraced(function* (): Effect.fn.Return<
          AllowanceAnswer,
          never,
          CurrentActor
        > {
          yield* CurrentActor
          const had = yield* Ref.getAndUpdate(calls, (n) => Math.max(0, n - 1))
          return had > 0
            ? AllowanceAnswer.cases.Taken.make({})
            : AllowanceAnswer.cases.UsedUp.make({ reason: memoryUsedUpWords, dailyCalls: O.none() })
        })

        return ModelAllowance.of({ take })
      })
    )
}
