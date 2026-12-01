/**
 * Structured answers from OpenRouter through `effect/ai`. Rules this service keeps so callers do not have to:
 *
 * - The key stays here, redacted. With no key, or AI turned off, every call fails with `noKey` and no request is made;
 *   the caller takes its non-AI path.
 * - One retry policy (`ModelPolicy`), and only for transient failures; a refused key or an answer that does not fit is
 *   never tried again. OpenRouter's own `models` list is the fallback inside one call.
 * - Answers are decoded with the caller's Schema; one that does not fit is `badAnswer`.
 * - Every attempt has a timeout and the call a deadline; an interrupted request cancels the call.
 *
 * A daily allowance of calls, and the words a screen shows, are the host's.
 *
 * @packageDocumentation
 */

import * as OpenRouterClient from "@effect/ai-openrouter/OpenRouterClient"
import * as OpenRouterLanguageModel from "@effect/ai-openrouter/OpenRouterLanguageModel"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import * as Span from "@beep/observability/Span"

import type { ModelPolicy, OpenRouterSettings } from "./OpenRouter.config.ts"
import type { ModelUnavailable } from "./OpenRouter.errors.ts"
import type { ModelPrompt, ModelStatus } from "./OpenRouter.schema.ts"
import { ModelAccess, modelAccessOf, modelStatusOf } from "./OpenRouter.schema.ts"
import { $OpenrouterId } from "./internal/identity.ts"
import { offService } from "./internal/offService.ts"
import type { AnswerSchema, ModelAnswer } from "./internal/plan.ts"
import { ask } from "./internal/plan.ts"

export type { AnswerSchema, ModelAnswer } from "./internal/plan.ts"

const $I = $OpenrouterId.create("OpenRouter")

type TokenCapped<A, E, R> = Effect.Effect<A, E, R> | Effect.Effect<A, E, Exclude<R, OpenRouterLanguageModel.Config>>

/** The cap on an answer's length, per call, as OpenRouter's request field. */
const withMaxTokens: {
  (maxOutputTokens: O.Option<number>): <A, E, R>(effect: Effect.Effect<A, E, R>) => TokenCapped<A, E, R>
  <A, E, R>(effect: Effect.Effect<A, E, R>, maxOutputTokens: O.Option<number>): TokenCapped<A, E, R>
} = dual(2, <A, E, R>(effect: Effect.Effect<A, E, R>, maxOutputTokens: O.Option<number>): TokenCapped<A, E, R> =>
  O.match(maxOutputTokens, {
    onNone: () => effect,
    onSome: (max_tokens) => OpenRouterLanguageModel.withConfigOverride(effect, { max_tokens })
  })
)

/**
 * What the model service does: what will answer, and one structured answer.
 *
 * @category services
 */
export interface OpenRouterShape {
  /** What will answer, for a status screen. */
  readonly status: ModelStatus
  /** One structured answer. Pass an `S.Struct`: models answer with a JSON object. */
  readonly generateObject: {
    <Sc extends AnswerSchema>(
      schema: Sc
    ): (self: ModelPrompt) => Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable>
    <Sc extends AnswerSchema>(self: ModelPrompt, schema: Sc): Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable>
  }
}

/**
 * One structured answer from a model, or why none came.
 *
 * @category services
 */
export class OpenRouter extends Context.Service<OpenRouter, OpenRouterShape>()($I`OpenRouter`) {
  /**
   * The service from the settings: on, it builds an `OpenRouterClient` with the key over the given `HttpClient`; off,
   * it builds nothing and every call fails with `noKey`.
   */
  static readonly layer: {
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter, never, HttpClient.HttpClient>
    (policy: ModelPolicy): (settings: OpenRouterSettings) => Layer.Layer<OpenRouter, never, HttpClient.HttpClient>
  } = dual(
    2,
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter, never, HttpClient.HttpClient> =>
      Layer.effect(
        OpenRouter,
        Effect.gen(function* () {
          const access = modelAccessOf(settings)
          if (ModelAccess.guards.off(access)) {
            const off = offService(access)
            const status: OpenRouterShape["status"] = off.status
            const generateObject: OpenRouterShape["generateObject"] = off.generateObject
            return OpenRouter.of({ status, generateObject })
          }
          const status: OpenRouterShape["status"] = modelStatusOf(access)
          const key = Redacted.value(access.apiKey)
          // The provider's text is logged in development only (Benjamin, 2026-11-29); there the key is cut out of it.
          const providerText = settings.providerText ? O.some(Str.replaceAll(key, "[REDACTED]")) : O.none()
          const models = yield* Layer.build(
            OpenRouterLanguageModel.model(access.model, {
              models: [access.model, ...access.fallbackModels],
              // Without it the provider sends Anthropic models the schema with `strict: null`, OpenRouter does not enforce
              // it, and Claude answers in a ```json fence the decoder refuses (seen live: every answer was badAnswer).
              strictJsonSchema: true
            }).pipe(
              // A failed status is read from the provider's raw body: the client's own 429 codec drops `error.type`, so
              // a spent quota ("insufficient_quota") would read as busy and be tried again three times.
              Layer.provide(
                OpenRouterClient.layer({ apiKey: access.apiKey, transformClient: HttpClient.filterStatusOk })
              )
            )
          )
          // What the span says, in OpenTelemetry's names: the model asked, then the one that answered, whether it was a
          // fallback, and what the whole call used (each attempt's own span beneath holds its own). Never the prompt
          // or the provider's error text: both can quote a row.
          const answerSpan = <A, E, R>(effect: Effect.Effect<ModelAnswer<A>, E, R>) =>
            effect.pipe(
              Span.before({ "gen_ai.request.model": access.model }),
              Span.after(({ answered }) => ({
                "gen_ai.response.model": answered.model,
                "app.ai.fallback": answered.fallback,
                "gen_ai.usage.input_tokens": answered.usage.inputTokens,
                "gen_ai.usage.output_tokens": answered.usage.outputTokens,
                ...O.match(answered.usage.costMicroUsd, {
                  onNone: () => ({}),
                  onSome: (cost) => ({ "app.ai.cost_micro_usd": cost })
                })
              })),
              Span.outcome()
            )
          const generateObject: OpenRouterShape["generateObject"] = dual(
            2,
            Effect.fn("OpenRouter.generateObject")(function* <Sc extends AnswerSchema>(
              self: ModelPrompt,
              schema: Sc
            ): Effect.fn.Return<ModelAnswer<Sc["Type"]>, ModelUnavailable> {
              return yield* ask({
                models,
                model: access.model,
                fallbackModels: access.fallbackModels,
                policy,
                prompt: self,
                schema,
                withConfig: withMaxTokens,
                providerText
              })
            }, answerSpan)
          )
          return OpenRouter.of({ status, generateObject })
        })
      )
  )

  /** `layer` over the platform's `fetch`: what a Worker uses. */
  static readonly layerFetch: {
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter>
    (policy: ModelPolicy): (settings: OpenRouterSettings) => Layer.Layer<OpenRouter>
  } = dual(2, (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter> =>
    OpenRouter.layer(settings, policy).pipe(Layer.provide(FetchHttpClient.layer))
  )
}
