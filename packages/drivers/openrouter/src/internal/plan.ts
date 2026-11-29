/**
 * The call path both the real service and the test layer run: one plan step with the policy's retries and the
 * explicit transient predicate, a timeout per attempt inside it and a deadline around it, failures turned into
 * `ModelUnavailable` with sanitized provider detail logged once per failed attempt.
 *
 * One step is a rule, not a convenience: a step whose `while` answers false hands over to the NEXT step of an
 * ExecutionPlan (effect/src/internal/executionPlan.ts), so a second step would ask another model after a bad answer,
 * which is a retry in all but name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as ExecutionPlan from "effect/ExecutionPlan"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Prompt from "effect/ai/Prompt"

import { ModelPolicy } from "../OpenRouter.config.ts"
import { ModelUnavailable } from "../OpenRouter.errors.ts"
import type { ModelId, ModelPrompt } from "../OpenRouter.schema.ts"
import {
  ModelAnswered,
  ModelName,
  ModelUsage,
  ReportedTokenTotals,
  isTransient,
  troubleOf
} from "../OpenRouter.schema.ts"
import { $OpenrouterId } from "./identity.ts"

const $I = $OpenrouterId.create("internal/plan")

const ProviderCostUsd = S.Finite.check(S.isGreaterThanOrEqualTo(0), S.isLessThan(1_000_000)).pipe(
  S.decodeTo(S.Natural, {
    decode: SchemaGetter.transform((dollars) => Math.round(dollars * 1_000_000)),
    encode: SchemaGetter.forbiddenEncoding
  }),
  $I.annoteSchema("ProviderCostUsd", { description: "Reported cost in dollars, decoded to millionths" })
)

class ProviderErrorBody extends S.Opaque<ProviderErrorBody, { readonly brand: unique symbol }>()(
  S.fromJsonString(
    S.Struct({
      error: S.Struct({
        message: S.String.check(S.isPattern(/\S/)).pipe(S.annotateKey({ description: "The provider's error message" }))
      }).pipe(S.annotateKey({ description: "The error reported by OpenRouter" }))
    })
  ).pipe($I.annoteSchema("ProviderErrorBody", { description: "An OpenRouter error response with a usable message" }))
) {}

/** Codecs for the provider's cost and HTTP error body. */
export const providerCodecs = { costUsd: ProviderCostUsd, errorBody: ProviderErrorBody }

const warningDetail = (reason: AiError.AiError["reason"]): string => {
  if ("http" in reason) {
    const { _tag: tag, http } = reason
    return S.decodeUnknownOption(ProviderErrorBody)(http?.body).pipe(
      O.map(({ error }) => error.message),
      O.orElse(() => O.map(O.fromNullishOr(http?.response), ({ status }) => `HTTP ${status}`)),
      O.match({ onNone: () => tag, onSome: (detail) => `${tag}: ${detail}` })
    )
  }
  return `${reason._tag}: ${reason.message}`
}

/** A schema a model can answer with: an object on the wire, decoded with no services. */
export type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

/** A structured answer and who gave it. */
export type ModelAnswer<A> = { readonly value: A; readonly answered: ModelAnswered }

/** One attempt took longer than the policy allows: not retried, worded as "down". */
class AttemptTimedOut extends S.TaggedError<AttemptTimedOut, { readonly brand: unique symbol }>()(
  "AttemptTimedOut",
  {},
  $I.annote("AttemptTimedOut", { description: "One model attempt exhausted its allotted time" })
) {}

/** Internal attempt error schemas used by the schema properties. */
export const attemptCodecs = { timedOut: AttemptTimedOut }

/**
 * Asks the model in `models` (a `LanguageModel` context) for one object, under `policy`. `model` and `fallbackModels`
 * say which answer was a fallback.
 */
export const ask = Effect.fnUntraced(function* <Sc extends AnswerSchema>(options: {
  readonly models: Context.Context<LanguageModel.LanguageModel>
  readonly model: ModelId
  readonly fallbackModels: ReadonlyArray<ModelId>
  readonly policy: ModelPolicy
  readonly prompt: ModelPrompt
  readonly schema: Sc
  readonly withConfig: <A, E, R>(
    effect: Effect.Effect<A, E, R>,
    maxOutputTokens: O.Option<number>
  ) => Effect.Effect<A, E, R>
  readonly sanitizeDetail: (detail: string) => string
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
      LanguageModel.generateObject({ prompt: message, schema: options.schema, objectName: prompt.name }),
      prompt.maxOutputTokens
    )
    .pipe(
      Effect.timeoutOrElse({ duration: policy.attemptTimeout, orElse: () => Effect.fail(AttemptTimedOut.make({})) }),
      Effect.tapError((error) =>
        Effect.logWarning("Model call failed").pipe(
          Effect.annotateLogs({
            "ai.model": options.model,
            "ai.detail": Str.takeLeft(300)(
              options.sanitizeDetail(AiError.isAiError(error) ? warningDetail(error.reason) : "timed out")
            )
          })
        )
      )
    )
  const response = yield* attempt.pipe(
    Effect.withExecutionPlan(plan),
    Effect.mapError((error): ModelUnavailable => {
      if (AiError.isAiError(error)) {
        const { trouble, retryable } = troubleOf(error)
        return ModelUnavailable.make({ trouble, retryable })
      }
      return ModelUnavailable.make({ trouble: "down", retryable: true })
    }),
    Effect.timeoutOrElse({
      duration: policy.deadline,
      orElse: () => Effect.fail(ModelUnavailable.make({ trouble: "down", retryable: true }))
    })
  )

  const model = A.findFirst(response.content, (part) => part.type === "response-metadata").pipe(
    O.flatMap((part) => S.decodeUnknownOption(ModelName)(part.modelId)),
    O.match({ onNone: () => options.model, onSome: identity })
  )
  const costMicroUsd = A.findFirst(response.content, (part) => part.type === "finish").pipe(
    O.flatMap((part) => S.decodeUnknownOption(ProviderCostUsd)(part.metadata.openrouter?.usage?.cost))
  )
  const { inputTokens, outputTokens } = yield* S.decodeEffect(ReportedTokenTotals)({
    inputTokens: response.usage.inputTokens.total,
    outputTokens: response.usage.outputTokens.total
  }).pipe(Effect.orDie)
  return {
    value: response.value,
    answered: ModelAnswered.make({
      model,
      fallback: A.some(options.fallbackModels, (fallback) => Str.startsWith(fallback)(model)),
      usage: ModelUsage.make({ inputTokens, outputTokens, costMicroUsd })
    })
  }
})
