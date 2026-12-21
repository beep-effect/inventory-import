/**
 * Structured answers from OpenRouter through `effect/ai`. Rules this service keeps so callers do not have to:
 *
 * **Details**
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
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import * as Span from "@beep/observability/Span"

import type { ModelPolicy, OpenRouterSettings } from "./OpenRouter.config.ts"
import type { ModelUnavailable } from "./OpenRouter.errors.ts"
import type { AnswerSchema, ModelAnswer, ModelPrompt, ModelStatus } from "./OpenRouter.schema.ts"
import { ModelAccess, modelAccessOf, modelStatusOf } from "./OpenRouter.schema.ts"
import { $I } from "./internal/identity.ts"
import { offService } from "./internal/offService.ts"
import { answeredAttributes, ask } from "./internal/plan.ts"

/**
 * The bound read tools for the current model request. A caller supplies none by default.
 *
 * @category services
 */
export const ModelTools = Context.Reference<O.Option<Toolkit.WithHandler<Record<string, Tool.Any>>>>(
  $I.id("ModelTools"),
  { defaultValue: O.none }
)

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
    /**
     * Data-last. Capture the response schema before supplying the prompt.
     *
     * **Example** (Use the same response schema with a scripted model)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import { OpenRouter, type OpenRouterShape } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     * const Prompt = ModelPrompt.make({ name: "greeting", prompt: "Say hello." })
     * const Greeting = S.Struct({ greeting: S.String })
     * const replies = [{ text: '{"greeting":"Hello"}', modelId: O.none() }]
     * const options = { model, fallbackModels: [], policy: ModelPolicy.default }
     *
     * const scripted = OpenRouterTest.scripted(replies, options)
     * const result = await Effect.runPromise(Effect.gen(function* () {
     *   const client: OpenRouterShape = yield* OpenRouter
     *   const generate = client.generateObject(Greeting)
     *   return yield* generate(Prompt)
     * }).pipe(Effect.provide(scripted.layer)))
     *
     * result.value
     * // => { greeting: "Hello" }
     * ```
     */
    <Sc extends AnswerSchema>(
      schema: Sc
    ): (self: ModelPrompt) => Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable>
    /**
     * Data-first. Supply the prompt and response schema in the same call.
     *
     * **Example** (Decode a scripted answer to a greeting prompt)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import { OpenRouter, type OpenRouterShape } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     * const Prompt = ModelPrompt.make({ name: "greeting", prompt: "Say hello." })
     * const Greeting = S.Struct({ greeting: S.String })
     * const replies = [{ text: '{"greeting":"Hello"}', modelId: O.none() }]
     * const options = { model, fallbackModels: [], policy: ModelPolicy.default }
     *
     * const scripted = OpenRouterTest.scripted(replies, options)
     * const result = await Effect.runPromise(Effect.gen(function* () {
     *   const client: OpenRouterShape = yield* OpenRouter
     *   return yield* client.generateObject(Prompt, Greeting)
     * }).pipe(Effect.provide(scripted.layer)))
     *
     * result.value.greeting
     * // => "Hello"
     * ```
     */
    <Sc extends AnswerSchema>(self: ModelPrompt, schema: Sc): Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable>
  }
}

/**
 * One structured answer from a model, or why none came.
 *
 * @category services
 */
export class OpenRouter extends Context.Service<OpenRouter, OpenRouterShape>()($I.id("OpenRouter")) {
  /**
   * The service from the settings: on, it builds an `OpenRouterClient` with the key over the given `HttpClient`; off,
   * it builds nothing and every call fails with `noKey`.
   */
  static readonly layer: {
    /**
     * Data-first. Build the service from settings and a retry policy together.
     *
     * **Example** (Read the disabled model status without calling the provider)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as FetchHttpClient from "effect/http/FetchHttpClient"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const settings = OpenRouterSettings.make({ model, enabled: false })
     * const service = OpenRouter.layer(settings, ModelPolicy.default).pipe(Layer.provide(FetchHttpClient.layer))
     *
     * OpenRouter.pipe(Effect.map(client => client.status.kind), Effect.provide(service), Effect.runSync)
     * // => "Off"
     * ```
     */
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter, never, HttpClient.HttpClient>
    /**
     * Data-last. Capture the retry policy before supplying host settings.
     *
     * **Example** (Keep the host policy when the deployment has no key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Layer from "effect/Layer"
     * import * as FetchHttpClient from "effect/http/FetchHttpClient"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const configure = OpenRouter.layer(ModelPolicy.default)
     * const service = configure(OpenRouterSettings.make({ model })).pipe(Layer.provide(FetchHttpClient.layer))
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind === "Off" && status.why === "NoKey"
     * // => true
     * ```
     */
    (policy: ModelPolicy): (settings: OpenRouterSettings) => Layer.Layer<OpenRouter, never, HttpClient.HttpClient>
  } = dual(
    2,
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter, never, HttpClient.HttpClient> =>
      Layer.effect(
        OpenRouter,
        Effect.gen(function* () {
          const access = modelAccessOf(settings)
          if (ModelAccess.guards.Off(access)) {
            const off = offService(access)
            const status: OpenRouterShape["status"] = off.status
            const generateObject: OpenRouterShape["generateObject"] = off.generateObject
            return OpenRouter.of({ status, generateObject })
          }
          const status: OpenRouterShape["status"] = modelStatusOf(access)
          // The provider's text is logged in development only; there the key is cut out of it.
          const providerText = settings.providerText
            ? O.some((text: string) => Str.replaceAll(Redacted.value(access.apiKey), "[REDACTED]")(text))
            : O.none()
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
              Span.after(({ answered }) => answeredAttributes(answered)),
              Span.outcome()
            )
          const generateObject: OpenRouterShape["generateObject"] = dual(
            2,
            Effect.fn("OpenRouter.generateObject")(function* <Sc extends AnswerSchema>(
              self: ModelPrompt,
              schema: Sc
            ): Effect.fn.Return<ModelAnswer<Sc["Type"]>, ModelUnavailable> {
              const tools = yield* ModelTools
              return yield* ask({
                toolkit: O.getOrUndefined(tools),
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
    /**
     * Data-first. Build the service from settings and a retry policy together.
     *
     * **Example** (Read the disabled model status without calling the provider)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const settings = OpenRouterSettings.make({ model, enabled: false })
     * const service = OpenRouter.layerFetch(settings, ModelPolicy.default)
     *
     * OpenRouter.pipe(Effect.map(client => client.status.kind), Effect.provide(service), Effect.runSync)
     * // => "Off"
     * ```
     */
    (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter>
    /**
     * Data-last. Capture the retry policy before supplying host settings.
     *
     * **Example** (Keep the host policy when the deployment has no key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const configure = OpenRouter.layerFetch(ModelPolicy.default)
     * const service = configure(OpenRouterSettings.make({ model }))
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind === "Off" && status.why === "NoKey"
     * // => true
     * ```
     */
    (policy: ModelPolicy): (settings: OpenRouterSettings) => Layer.Layer<OpenRouter>
  } = dual(2, (settings: OpenRouterSettings, policy: ModelPolicy): Layer.Layer<OpenRouter> =>
    OpenRouter.layer(settings, policy).pipe(Layer.provide(FetchHttpClient.layer))
  )
}
