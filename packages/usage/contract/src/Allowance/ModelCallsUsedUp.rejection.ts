/**
 * The refusal returned when an organization has used its model-call allowance.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** How many calls one organization can reserve in a rolling day. */
export const dailyModelCalls = 40

/** The shared opening of the sentences that explain why the model was skipped. */
export const usedUpWords = `The day's ${dailyModelCalls} AI calls are used`

/** The key check could not ask the model because the organization has no calls left. */
export class ModelCallsUsedUp extends S.TaggedError<ModelCallsUsedUp, { readonly brand: unique symbol }>()(
  "ModelCallsUsedUp",
  { reason: S.String.pipe(S.annotateKey({ description: "What happened, in words for the person." })) },
  { httpApiStatus: 429, description: "The day's model calls are used: the model was not asked." }
) {}

export declare namespace ModelCallsUsedUp {
  /** The public refusal sent to the browser. */
  export interface Encoded {
    readonly _tag: "ModelCallsUsedUp"
    readonly reason: string
  }
}
