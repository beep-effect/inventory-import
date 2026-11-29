/**
 * The disabled model service used by the live and test layers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"

import { ModelUnavailable } from "../OpenRouter.errors.ts"
import type { ModelAccess, ModelPrompt } from "../OpenRouter.schema.ts"
import { ModelStatus } from "../OpenRouter.schema.ts"
import type { OpenRouterShape } from "../OpenRouter.service.ts"
import type { AnswerSchema } from "./plan.ts"

/** Builds the off status and the same traced failure for either call form. */
export const offService = ({ why, model }: Pick<ModelAccess.Off, "why" | "model">): OpenRouterShape => {
  const status: OpenRouterShape["status"] = ModelStatus.cases.off.make({ why, model })
  const generateObject: OpenRouterShape["generateObject"] = dual<
    OpenRouterShape["generateObject"],
    (self: ModelPrompt, schema: AnswerSchema) => Effect.Effect<never, ModelUnavailable>
  >(
    2,
    Effect.fn("OpenRouter.generateObject")(function* (): Effect.fn.Return<never, ModelUnavailable> {
      return yield* ModelUnavailable.make({ trouble: "noKey", retryable: false })
    })
  )
  return { status, generateObject }
}
