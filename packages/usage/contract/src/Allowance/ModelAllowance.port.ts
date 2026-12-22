/**
 * Each feature reserves a call through {@link ModelAllowanceGateway} before asking a model.
 * The site's Worker sends `TakeCall` to the usage model over its service binding.
 *
 * **Details**
 *
 * The {@link dailyModelCalls} allowance resets at midnight UTC. The allowance reports when a call cannot be counted so a caller
 * with a rules-based path can use it without asking a model.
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

import { $I } from "../internal/identity.ts"
import { dailyModelCalls } from "./ModelCall.payload.ts"
import type { AllowanceAnswer } from "./values/AllowanceAnswer.value.ts"
import type { ModelCallPurpose } from "./values/ModelCallPurpose.value.ts"

/**
 * The words for an allowance that is used up, the start of every sentence that says so.
 *
 * @see {@link usedUpSentence} for the complete message with the reset time
 * @category constants
 */
export const usedUpWords = `The day's ${dailyModelCalls} AI calls are used`

/**
 * The sentence a person reads when the day's calls are used and nothing answers by its rules instead (the check that
 * the key works). It tells the person that the calls return at midnight UTC.
 *
 * @see {@link uncountedSentence} for the message when counting fails
 * @category constants
 */
export const usedUpSentence = Sentence.make(`${usedUpWords}. They come back at midnight UTC.`)

/**
 * The sentence a person reads when the day's calls could not be counted (the usage model's Worker unreachable or
 * failing) and nothing answers by its rules instead (the check that the key works), and the reason the rules give
 * when they answer in the model's place.
 * decision: 2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer
 *
 * @see {@link usedUpSentence} for the message when the daily limit is reached
 * @category constants
 */
export const uncountedSentence = Sentence.make(
  "The AI calls could not be counted just now, so the model was not asked. Try again in a moment."
)

/**
 * The day's model calls could not be counted: the model was not asked.
 *
 * **Details**
 *
 * The day's model calls could not be counted: nothing was asked. Only the check that the key works fails with it;
 * a feature with a non-AI path answers by its rules instead.
 *
 * @see {@link ModelCallsUncounted.Encoded} for the refusal tag and reason
 * @see {@link uncountedSentence} for the message when counting fails
 * @category errors
 */
export class ModelCallsUncounted extends S.TaggedError<ModelCallsUncounted, { readonly brand: unique symbol }>(
  $I.id("ModelCallsUncounted")
)(
  "ModelCallsUncounted",
  { reason: Sentence.pipe(S.annotateKey({ description: "What happened, in words for the person." })) },
  {
    description: "The day's model calls could not be counted: the model was not asked.",
    httpApiStatus: 503
  }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }
}
export declare namespace ModelCallsUncounted {
  /**
   * The refusal returned when the allowance service cannot count a call.
   *
   * @see {@link ModelCallsUncounted} for the failure when counting is unavailable
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ModelCallsUncounted"
    readonly reason: Sentence.Encoded
  }
}

/**
 * The day's model calls are used: the model was not asked.
 *
 * **Details**
 *
 * The organization has used the day's model calls: nothing was asked. Every model feature draws on the same
 * allowance; a feature with a non-AI path answers by its rules instead of failing with this.
 *
 * @see {@link ModelCallsUsedUp.Encoded} for the refusal tag and reason
 * @see {@link usedUpSentence} for the message with the reset time
 * @category errors
 */
export class ModelCallsUsedUp extends S.TaggedError<ModelCallsUsedUp, { readonly brand: unique symbol }>(
  $I.id("ModelCallsUsedUp")
)(
  "ModelCallsUsedUp",
  { reason: Sentence.pipe(S.annotateKey({ description: "What happened, in words for the person." })) },
  {
    description: "The day's model calls are used: the model was not asked.",
    httpApiStatus: 429
  }
) {
  /** A refusal: one Warn line naming who was refused what, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Warn"
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace ModelCallsUsedUp {
  /**
   * The refusal returned when the organization's daily allowance is exhausted.
   *
   * @see {@link ModelCallsUsedUp} for the failure when the daily limit is reached
   * @category models
   */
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
   * @see {@link AllowanceAnswer} for when the caller may ask the model
   * @see {@link ModelCallPurpose} for the operations that draw from the allowance
   */
  readonly take: (purpose: ModelCallPurpose) => Effect.Effect<AllowanceAnswer, never, CurrentActor>
}

/**
 * The organization's daily allowance of model calls, shared by every feature that asks a model.
 *
 * @see {@link ModelAllowanceGatewayShape.take} for when to reserve a call
 * @category services
 */
export class ModelAllowanceGateway extends Context.Service<ModelAllowanceGateway, ModelAllowanceGatewayShape>()(
  $I.id("ModelAllowanceGateway")
) {}
