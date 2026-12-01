/**
 * The daily allowance of model calls, as another part of the app may ask for it: every feature that asks a model
 * takes one call from its organization's allowance first, and this is the only way in. It moved here from the access
 * contract at move 2's hosted half (Benjamin, 2026-11-27: "packages/usage/contract, which also takes the
 * `ModelAllowance` gateway"), when its Layer became a `TakeCall` sent to the usage model's server Api over the service binding
 * (the site's Worker, `apps/inventory/src/server/Models.service.ts`). Its shape did not change, so the catalog's port and the three askers
 * (the table assistant, the suggestions, the check that the key works) did not either.
 *
 * The one thing not to break: the 40 come back together at midnight UTC (decision 25), and the sentence a person reads
 * when they are used says so; a feature with a path by the rules answers by its rules instead of failing.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import type { CurrentActor } from "@inventory/kernel/Actor"
import { Sentence } from "@inventory/kernel/Text"

import { $UsageContractId } from "../internal/identity.ts"
import { dailyModelCalls } from "./ModelCall.payload.ts"
import type { AllowanceAnswer } from "./values/AllowanceAnswer.value.ts"
import type { ModelCallPurpose } from "./values/ModelCallPurpose.value.ts"

const $I = $UsageContractId.create("Allowance/ModelAllowance")

/** The words for an allowance that is used up, the start of every sentence that says so. */
export const usedUpWords = `The day's ${dailyModelCalls} AI calls are used`

/**
 * The sentence a person reads when the day's calls are used and nothing answers by its rules instead (the check that
 * the key works): when they come back, at midnight UTC (decision 25; the words are Benjamin's, 2026-11-27,
 * "Midnight UTC").
 */
export const usedUpSentence = Sentence.make(`${usedUpWords}. They come back at midnight UTC.`)

/**
 * The sentence a person reads when the day's calls could not be counted (the usage model's Worker unreachable or
 * failing) and nothing answers by its rules instead (the check that the key works), and the reason the rules give
 * when they answer in the model's place (decision of 2026-12-01, "When the day's AI calls cannot be counted, the model
 * is not asked and the rules answer").
 */
export const uncountedSentence = Sentence.make(
  "The AI calls could not be counted just now, so the model was not asked. Try again in a moment."
)

/**
 * The day's model calls could not be counted: nothing was asked. Only the check that the key works fails with it;
 * a feature with a non-AI path answers by its rules instead.
 *
 * @category errors
 */
export class ModelCallsUncounted extends S.TaggedError<ModelCallsUncounted, { readonly brand: unique symbol }>(
  $I`ModelCallsUncounted`
)(
  "ModelCallsUncounted",
  { reason: Sentence.pipe(S.annotateKey({ description: "What happened, in words for the person." })) },
  $I.annoteError<ModelCallsUncounted>("ModelCallsUncounted", {
    description: "The day's model calls could not be counted: the model was not asked.",
    httpApiStatus: 503
  })
) {
  /** A refusal: one Warn line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
/**
 * `ModelCallsUncounted` on the wire.
 *
 * @category models
 */
export declare namespace ModelCallsUncounted {
  export interface Encoded {
    readonly _tag: "ModelCallsUncounted"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The organization has used the day's model calls: nothing was asked. Every model feature draws on the same
 * allowance; a feature with a non-AI path answers by its rules instead of failing with this.
 *
 * @category errors
 */
export class ModelCallsUsedUp extends S.TaggedError<ModelCallsUsedUp, { readonly brand: unique symbol }>(
  $I`ModelCallsUsedUp`
)(
  "ModelCallsUsedUp",
  { reason: Sentence.pipe(S.annotateKey({ description: "What happened, in words for the person." })) },
  $I.annoteError<ModelCallsUsedUp>("ModelCallsUsedUp", {
    description: "The day's model calls are used: the model was not asked.",
    httpApiStatus: 429
  })
) {
  /** A refusal: one Warn line naming who was refused what, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
/**
 * `ModelCallsUsedUp` on the wire.
 *
 * @category models
 */
export declare namespace ModelCallsUsedUp {
  export interface Encoded {
    readonly _tag: "ModelCallsUsedUp"
    readonly reason: Sentence.Encoded
  }
}

/**
 * What the daily allowance of model calls does: take one call for a purpose.
 *
 * @category services
 */
export interface ModelAllowanceGatewayShape {
  /**
   * One call from the actor's organization's allowance, taken before the call is made, so a call that fails still
   * counts. The day is a UTC day: the 40 come back together at midnight UTC.
   */
  readonly take: (purpose: ModelCallPurpose) => Effect.Effect<AllowanceAnswer, never, CurrentActor>
}

/**
 * The organization's daily allowance of model calls, shared by every feature that asks a model.
 *
 * @category services
 */
export class ModelAllowanceGateway extends Context.Service<ModelAllowanceGateway, ModelAllowanceGatewayShape>()(
  $I`ModelAllowanceGateway`
) {}
