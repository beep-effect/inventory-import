/**
 * Who supplied a model answer and the reason given when the rules had to answer.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

/**
 * A structured answer, and which model gave it (the screen says which one answered).
 *
 * @category models
 */
export interface ModelAnswered<A> {
  readonly value: A
  readonly answeredBy: AnsweredBy.Model
}

/**
 * The last step of every feature: when no model could answer, the caller's non-AI result, marked as the rules' answer
 * with the reason, so the screen can say which one answered.
 *
 * @category combinators
 */
export const answeredByRules =
  <B>(rules: (error: AiUnavailable) => B) =>
  <A, R>(
    self: Effect.Effect<ModelAnswered<A>, AiUnavailable, R>
  ): Effect.Effect<{ readonly value: A | B; readonly answeredBy: AnsweredBy }, never, R> =>
    self.pipe(
      Effect.map((answer): { readonly value: A | B; readonly answeredBy: AnsweredBy } => answer),
      Effect.catchTag("AiUnavailable", (error) =>
        Effect.succeed({ value: rules(error), answeredBy: AnsweredBy.cases.Rules.make({ reason: error.reason }) })
      )
    )
