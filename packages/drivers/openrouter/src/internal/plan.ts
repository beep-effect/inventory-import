/**
 * The call path both the real service and the test layer run: one plan step with the policy's retries and the
 * explicit transient predicate, a timeout per attempt inside it and a deadline around it, failures turned into
 * `ModelUnavailable` with sanitized provider detail logged once per failed attempt.
 *
 * **Details**
 *
 * One step is a rule, not a convenience: a step whose `while` answers false hands over to the NEXT step of an
 * execution plan, so a second step would ask another model after a bad answer,
 * which is a retry in all but name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ExecutionPlan from "effect/ExecutionPlan"
import { identity } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Prompt from "effect/ai/Prompt"
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"

import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ModelPolicy } from "../OpenRouter.config.ts"
import { ModelUnavailable } from "../OpenRouter.errors.ts"
import { modelCalls, modelCost, modelTokens } from "../OpenRouter.metrics.ts"
import type { AnswerSchema, ModelAnswer, ModelId, ModelPrompt } from "../OpenRouter.schema.ts"
import {
  ModelAnswered,
  ModelName,
  ModelUsage,
  ReportedTokenTotals,
  isFallbackOf,
  isTransient
} from "../OpenRouter.schema.ts"
import { $I } from "./identity.ts"

const ProviderCostUsd = S.Finite.check(S.isGreaterThanOrEqualTo(0), S.isLessThan(1_000_000)).pipe(
  S.decodeTo(S.Natural, {
    decode: SchemaGetter.transform((dollars) => Math.round(dollars * 1_000_000)),
    encode: SchemaGetter.forbiddenEncoding
  }),
  $I.annotate("ProviderCostUsd", { description: "Reported cost in dollars, decoded to millionths" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

class ProviderErrorBody extends S.Opaque<ProviderErrorBody, { readonly brand: unique symbol }>()(
  S.fromJsonString(
    S.Struct({
      error: S.Struct({
        message: S.String.check(S.isPattern(/\S/)).pipe(S.annotateKey({ description: "The provider's error message" }))
      }).pipe(S.annotateKey({ description: "The error reported by OpenRouter" }))
    })
  ).pipe($I.annotate("ProviderErrorBody", { description: "An OpenRouter error response with a usable message" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/**
 * What a call's span and its log line say of the answer, in OpenTelemetry's names: the model that answered, whether
 * it was a fallback, the tokens and the cost when the provider gave one. Never the prompt or the answer.
 *
 * @category getters
 */
export const answeredAttributes = (answered: ModelAnswered) => ({
  "gen_ai.response.model": answered.model,
  "app.ai.fallback": answered.fallback,
  "gen_ai.usage.input_tokens": answered.usage.inputTokens,
  "gen_ai.usage.output_tokens": answered.usage.outputTokens,
  ...O.match(answered.usage.costMicroUsd, {
    onNone: () => ({}),
    onSome: (cost) => ({ "app.ai.cost_micro_usd": cost })
  })
})

/**
 * Codecs for the provider's cost and HTTP error body.
 *
 * @category constants
 */
export const providerCodecs = { costUsd: ProviderCostUsd, errorBody: ProviderErrorBody }

const warningDetail = (reason: AiError.AiError["reason"]): string => {
  if ("http" in reason) {
    const { _tag: tag, http } = reason
    return ProviderErrorBody.decodeUnknownOption(http?.body).pipe(
      O.map(({ error }) => error.message),
      O.orElse(() => O.map(O.fromNullishOr(http?.response), ({ status }) => `HTTP ${status}`)),
      O.match({ onNone: () => tag, onSome: (detail) => `${tag}: ${detail}` })
    )
  }
  return `${reason._tag}: ${reason.message}`
}

/** One attempt took longer than the policy allows: not retried, worded as "Down". */
class AttemptTimedOut extends S.TaggedError<AttemptTimedOut, { readonly brand: unique symbol }>(
  $I.id("AttemptTimedOut")
)("AttemptTimedOut", {}, { description: "One model attempt exhausted its allotted time" }) {}

/**
 * Internal attempt error schemas used by the schema properties.
 *
 * @category constants
 */
export const attemptCodecs = { timedOut: AttemptTimedOut }

/**
 * Asks the model in `models` (a `LanguageModel` context) for one object, under `policy`. `model` and `fallbackModels`
 * say which answer was a fallback.
 *
 * @category programs
 */
export const ask = Effect.fnUntraced(
  function* <Sc extends AnswerSchema>(options: {
    readonly toolkit?: Toolkit.WithHandler<Record<string, Tool.Any>> | undefined
    readonly models: Context.Context<LanguageModel.LanguageModel>
    readonly model: ModelId
    readonly fallbackModels: ReadonlyArray<ModelId>
    readonly policy: ModelPolicy
    readonly prompt: ModelPrompt
    readonly schema: Sc
    readonly withConfig: {
      (maxOutputTokens: O.Option<number>): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
      <A, E, R>(effect: Effect.Effect<A, E, R>, maxOutputTokens: O.Option<number>): Effect.Effect<A, E, R>
    }
    /**
     * How the provider's own error text is cleaned before it is logged as `ai.detail`; none where it is not logged at
     * all, which is every deployed stage: the text can quote a row of the person's file.
     */
    readonly providerText: O.Option<(detail: string) => string>
  }): Effect.fn.Return<ModelAnswer<Sc["Type"]>, ModelUnavailable> {
    const { policy, prompt } = options
    const message = O.match(prompt.system, {
      onNone: () => Prompt.make(prompt.prompt),
      onSome: (system) => Prompt.setSystem(Prompt.make(prompt.prompt), system)
    })
    const plan = ExecutionPlan.make({
      provide: options.models,
      attempts: policy.retries + 1,
      schedule: ModelPolicy.schedule(policy),
      while: (error: AiError.AiError | AttemptTimedOut) => AiError.isAiError(error) && isTransient(error)
    })
    const attempt = options
      .withConfig(
        Effect.gen(function* () {
          const output = { schema: options.schema, objectName: prompt.name }
          let conversation = message
          const rounds: Array<LanguageModel.GenerateTextResponse<Record<never, never>>> = []
          // Two rounds for discovery and follow-up. The last step can only return the structured object.
          const supplied = O.fromUndefinedOr(options.toolkit)
          if (O.isSome(supplied)) {
            for (let round = 0; round < 2; round++) {
              // DomainAi erases the tool names. All handlers are already bound and return failures as data.
              const toolkit: Toolkit.WithHandler<Record<never, never>> = {
                tools: supplied.value.tools,
                handle: supplied.value.handle
              }
              const step = yield* LanguageModel.generateObject({
                ...output,
                prompt: conversation,
                toolkit,
                allowEmpty: true
              })
              if (A.isReadonlyArrayEmpty(step.toolCalls)) {
                if (O.isSome(step.value))
                  return { value: step.value.value, content: step.content, rounds: A.append(rounds, step) }
                return yield* AiError.make({
                  module: "OpenRouter",
                  method: "generateObject",
                  reason: AiError.InvalidOutputError.make({
                    description: "Expected a structured answer or a tool call"
                  })
                })
              }
              rounds.push(step)
              conversation = Prompt.concat(conversation, Prompt.fromResponseParts(step.content))
            }
          }
          const final = yield* LanguageModel.generateObject({ ...output, prompt: conversation })
          return { value: final.value, content: final.content, rounds: A.append(rounds, final) }
        }),
        prompt.maxOutputTokens
      )
      .pipe(
        // The client reads the reply's `created` seconds as a date and dies when no date can hold them: that reply is
        // malformed, so it is the invalid output it is (a bad answer, logged like any other), not a crash.
        Effect.catchDefect((defect) =>
          Cause.isIllegalArgumentError(defect)
            ? Effect.fail(
                AiError.make({
                  module: "OpenRouter",
                  method: "generateObject",
                  reason: AiError.InvalidOutputError.make({ description: defect.message })
                })
              )
            : Effect.die(defect)
        ),
        Effect.timeoutOrElse({ duration: policy.attemptTimeout, orElse: () => Effect.fail(AttemptTimedOut.make({})) }),
        Effect.tapError((error) => {
          // The attempt's failure by its name alone: the provider's reason, or the timeout.
          const failed = AiError.isAiError(error) ? error.reason : error
          return Effect.logWarning("Model call failed").pipe(
            Span.logAnnotations({
              "gen_ai.request.model": options.model,
              "error.type": Span.errorType(failed),
              ...O.match(options.providerText, {
                onNone: () => ({}),
                onSome: (clean) => ({
                  "ai.detail": Str.takeLeft(300)(
                    clean(AiError.isAiError(error) ? warningDetail(error.reason) : "timed out")
                  )
                })
              })
            })
          )
        })
      )
    const response = yield* attempt.pipe(
      Effect.withExecutionPlan(plan),
      Effect.mapError((error): ModelUnavailable => {
        if (AiError.isAiError(error)) {
          return ModelUnavailable.fromProviderError(error)
        }
        return ModelUnavailable.make({ trouble: "Down", retryable: true })
      }),
      Effect.timeoutOrElse({
        duration: policy.deadline,
        orElse: () => Effect.fail(ModelUnavailable.make({ trouble: "Down", retryable: true }))
      })
    )

    const model = A.findFirst(response.content, (part) => part.type === "response-metadata").pipe(
      O.flatMap((part) => ModelName.decodeUnknownOption(part.modelId)),
      O.match({ onNone: () => options.model, onSome: identity })
    )
    // A missing price on any round leaves the total unknown.
    const costMicroUsd = O.map(
      O.all(
        A.map(response.rounds, (round) =>
          A.findFirst(round.content, (part) => part.type === "finish").pipe(
            O.flatMap((part) => ProviderCostUsd.decodeUnknownOption(part.metadata.openrouter?.usage?.cost))
          )
        )
      ),
      Num.sumAll
    )
    const totals = yield* Effect.forEach(
      response.rounds,
      (round) =>
        ReportedTokenTotals.decodeEffect({
          inputTokens: round.usage.inputTokens.total,
          outputTokens: round.usage.outputTokens.total
        }),
      { concurrency: 1 }
    ).pipe(
      // Totals the provider sent that are not counts are a malformed reply: said as a bad answer, as one that does not
      // fit the caller's schema does.
      // decision: 2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once
      Effect.catchTag("SchemaError", () =>
        Effect.fail(ModelUnavailable.make({ trouble: "BadAnswer", retryable: false }))
      )
    )
    return {
      value: response.value,
      answered: ModelAnswered.make({
        model,
        fallback: isFallbackOf(model, { model: options.model, fallbackModels: options.fallbackModels }),
        usage: ModelUsage.make({
          inputTokens: A.reduce(totals, 0, (sum, round) => sum + round.inputTokens),
          outputTokens: A.reduce(totals, 0, (sum, round) => sum + round.outputTokens),
          costMicroUsd
        })
      })
    }
  },
  // One Info line for each call, however many attempts it took: the model asked, then either the one that answered,
  // whether it was a fallback, the tokens and the cost, or the trouble it ended in. Never the prompt, the answer or
  // the provider's text.
  (effect, options) =>
    effect.pipe(
      Effect.tap(({ answered }) =>
        Span.line("Model answered", { "gen_ai.request.model": options.model, ...answeredAttributes(answered) })
      ),
      Effect.tap(({ answered }) => {
        const model = { "gen_ai.request.model": options.model, "app.ai.fallback": `${answered.fallback}` }
        return Effect.all(
          [
            Meter.put(modelCalls, { ...model, "app.outcome": "Ok" }, 1),
            Meter.put(modelTokens, { ...model, "gen_ai.token.type": "input" }, answered.usage.inputTokens),
            Meter.put(modelTokens, { ...model, "gen_ai.token.type": "output" }, answered.usage.outputTokens),
            O.match(answered.usage.costMicroUsd, {
              onNone: () => Effect.void,
              onSome: (cost) => Meter.put(modelCost, model, cost)
            })
          ],
          { discard: true, concurrency: 1 }
        )
      }),
      Effect.tapError((error) =>
        Effect.andThen(
          Span.line("Model did not answer", { "gen_ai.request.model": options.model, "error.type": error.trouble }),
          Meter.put(
            modelCalls,
            { "gen_ai.request.model": options.model, "app.outcome": "Refused", "error.type": error.trouble },
            1
          )
        )
      )
    )
)
