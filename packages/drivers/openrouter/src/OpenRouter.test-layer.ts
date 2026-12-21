/**
 * The model for tests, with no key and no spend: off; a scripted model whose replies (or failures) are played in
 * order through the real call path, so the policy, the timeouts and the trouble mapping are the driver's own; and the
 * real OpenRouter client over a scripted HTTP transport, for what is sent and how statuses map.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import type * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { ModelPolicy, OpenRouterSettings } from "./OpenRouter.config.ts"
import type { ModelUnavailable } from "./OpenRouter.errors.ts"
import type { AnswerSchema, ModelAnswer, ModelId, OffReason } from "./OpenRouter.schema.ts"
import { ModelStatus as Status } from "./OpenRouter.schema.ts"
import type { OpenRouterShape } from "./OpenRouter.service.ts"
import { OpenRouter } from "./OpenRouter.service.ts"
import { $I } from "./internal/identity.ts"
import { offService } from "./internal/offService.ts"
import { ask } from "./internal/plan.ts"

/** The scripted model was asked with no reply in its script: the test's own mistake, so a defect with a tag. */
class ScriptRanOut extends S.TaggedError<ScriptRanOut, { readonly brand: unique symbol }>($I.id("ScriptRanOut"))(
  "ScriptRanOut",
  { message: S.String },
  {
    description: "The scripted model was asked with no reply in its script"
  }
) {}

/**
 * One scripted reply: the text the model answers (JSON for a structured answer), no answer at all (`hang`, for the
 * timeouts), or the failure it fails with.
 *
 * @category models
 */
export type ScriptedReply =
  | { readonly text: string; readonly modelId: O.Option<string> }
  | { readonly parts: ReplyParts }
  | { readonly hang: true }
  | AiError.AiError

/** The parts of one reply, as `LanguageModel.make` takes them from a provider's `generateText`. */
type ReplyParts = Effect.Success<ReturnType<Parameters<typeof LanguageModel.make>[0]["generateText"]>>

/**
 * Model test layers.
 *
 * @category layers
 */
export class OpenRouterTest {
  private constructor() {}

  /** AI off: the status says why, and every call fails with `noKey` without a request. */
  static readonly off: {
    /**
     * Data-first. Supply the off reason and configured model together.
     *
     * **Example** (Simulate a disabled model without a provider)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const service = OpenRouterTest.off("Disabled", model)
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind === "Off" && status.why === "Disabled"
     * // => true
     * ```
     */
    (why: OffReason, model: ModelId): Layer.Layer<OpenRouter>
    /**
     * Data-last. Keep the configured model while choosing an off reason.
     *
     * **Example** (Simulate a deployment with no model key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const turnOff = OpenRouterTest.off(model)
     * const service = turnOff("NoKey")
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind === "Off" && status.why === "NoKey"
     * // => true
     * ```
     */
    (model: ModelId): (why: OffReason) => Layer.Layer<OpenRouter>
  } = dual(2, (why: OffReason, model: ModelId): Layer.Layer<OpenRouter> =>
    Layer.sync(OpenRouter, () => {
      const off = offService({ why, model })
      const status: OpenRouterShape["status"] = off.status
      const generateObject: OpenRouterShape["generateObject"] = off.generateObject
      return OpenRouter.of({ status, generateObject })
    })
  )

  /**
   * A model that plays `replies` in order, one per attempt, through the real call path; past the end the last reply
   * plays again. `calls` reads how many attempts reached the model.
   */
  static readonly scripted: {
    /**
     * Data-first. Supply the replies and model policy together.
     *
     * **Example** (Count how many attempts reached the scripted model)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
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
     * await Effect.runPromise(OpenRouter.use((client) => client.generateObject(Prompt, Greeting)).pipe(
     *   Effect.provide(scripted.layer)
     * ))
     * scripted.calls()
     * // => 1
     * ```
     */
    (
      replies: ReadonlyArray<ScriptedReply>,
      options: {
        readonly model: ModelId
        readonly fallbackModels: ReadonlyArray<ModelId>
        readonly policy: ModelPolicy
      }
    ): { readonly layer: Layer.Layer<OpenRouter>; readonly calls: () => number }
    /**
     * Data-last. Capture a model policy before choosing its replies.
     *
     * **Example** (Reuse a model policy for a separate script)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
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
     * const withPolicy = OpenRouterTest.scripted(options)
     * const scripted = withPolicy(replies)
     * const result = await Effect.runPromise(OpenRouter.use((client) => client.generateObject(Prompt, Greeting)).pipe(
     *   Effect.provide(scripted.layer)
     * ))
     * result.value
     * // => { greeting: "Hello" }
     * ```
     */
    (options: {
      readonly model: ModelId
      readonly fallbackModels: ReadonlyArray<ModelId>
      readonly policy: ModelPolicy
    }): (replies: ReadonlyArray<ScriptedReply>) => {
      readonly layer: Layer.Layer<OpenRouter>
      readonly calls: () => number
    }
  } = dual(
    2,
    (
      replies: ReadonlyArray<ScriptedReply>,
      options: {
        readonly model: ModelId
        readonly fallbackModels: ReadonlyArray<ModelId>
        readonly policy: ModelPolicy
      }
    ): { readonly layer: Layer.Layer<OpenRouter>; readonly calls: () => number } => {
      const count = MutableRef.make(0)
      const layer = Layer.effect(
        OpenRouter,
        Effect.gen(function* () {
          const cursor = MutableRef.make(0)
          const { fallbackModels, policy } = options
          const status: OpenRouterShape["status"] = Status.cases.On.make({
            model: options.model,
            fallbackModels
          })
          /** One attempt: the next reply of the script, played through the real call path. */
          const generateText = Effect.fnUntraced(function* (): Effect.fn.Return<ReplyParts, AiError.AiError> {
            MutableRef.increment(count)
            const index = MutableRef.getAndIncrement(cursor)
            // Past the end of the script, the last reply plays again: a test that asks many times scripts it once.
            const reply = O.orElse(A.get(replies, index), () => A.last(replies))
            if (O.isNone(reply)) return yield* Effect.die(ScriptRanOut.make({ message: "The script has no replies" }))
            if ("parts" in reply.value) return reply.value.parts
            if ("hang" in reply.value) return yield* Effect.never
            if ("text" in reply.value) {
              return [
                {
                  type: "response-metadata" as const,
                  modelId: O.match(reply.value.modelId, { onNone: () => options.model, onSome: identity })
                },
                { type: "text" as const, text: reply.value.text }
              ]
            }
            return yield* reply.value
          })
          const languageModel = yield* LanguageModel.make({
            generateText,
            streamText: () => Stream.empty
          })
          const models = Context.make(LanguageModel.LanguageModel, languageModel)
          const generateObject: OpenRouterShape["generateObject"] = dual(
            (args) => args.length >= 2,
            Effect.fn("OpenRouter.generateObject")(function* <Sc extends AnswerSchema>(
              self: Parameters<OpenRouterShape["generateObject"]>[0],
              schema: Sc,
              toolkit?: Toolkit.WithHandler<Record<string, Tool.Any>>
            ): Effect.fn.Return<ModelAnswer<Sc["Type"]>, ModelUnavailable> {
              return yield* ask({
                models,
                model: options.model,
                fallbackModels,
                policy,
                prompt: self,
                toolkit,
                schema,
                withConfig: dual(
                  2,
                  <A, E, R>(
                    effect: Effect.Effect<A, E, R>,
                    _maxOutputTokens: O.Option<number>
                  ): Effect.Effect<A, E, R> => effect
                ),
                providerText: O.some(identity)
              })
            })
          )
          return OpenRouter.of({ status, generateObject })
        })
      )
      return { layer, calls: () => MutableRef.get(count) }
    }
  )

  /**
   * The real service over a scripted HTTP transport: `respond` answers each request OpenRouter's client sends.
   */
  static readonly overHttp: {
    /**
     * Data-first. Build the service with its settings, transport and policy.
     *
     * **Example** (Do not send a request when the test settings have no key)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * let requests = 0
     * const respond = () => {
     *   requests += 1
     *   return new Response("{}", { status: 500 })
     * }
     * const settings = OpenRouterSettings.make({ model })
     * const service = OpenRouterTest.overHttp(settings, respond, ModelPolicy.default)
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind
     * // => "Off"
     * requests
     * // => 0
     * ```
     */
    (
      settings: OpenRouterSettings,
      respond: (request: HttpClientRequest.HttpClientRequest) => Response,
      policy: ModelPolicy
    ): Layer.Layer<OpenRouter>
    /**
     * Data-last. Capture the test transport and policy before choosing settings.
     *
     * **Example** (Use the same transport with AI disabled)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { OpenRouter } from "@beep/openrouter/OpenRouter"
     * import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
     * import { ModelId } from "@beep/openrouter/OpenRouterModel"
     * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
     *
     * const model = ModelId.make("scripted/primary")
     *
     * const respond = () => new Response("{}", { status: 500 })
     * const configure = OpenRouterTest.overHttp(respond, ModelPolicy.default)
     * const service = configure(OpenRouterSettings.make({ model, enabled: false }))
     * const status = OpenRouter.pipe(Effect.map(client => client.status), Effect.provide(service), Effect.runSync)
     *
     * status.kind === "Off" && status.why === "Disabled"
     * // => true
     * ```
     */
    (
      respond: (request: HttpClientRequest.HttpClientRequest) => Response,
      policy: ModelPolicy
    ): (settings: OpenRouterSettings) => Layer.Layer<OpenRouter>
  } = dual(
    3,
    (
      settings: OpenRouterSettings,
      respond: (request: HttpClientRequest.HttpClientRequest) => Response,
      policy: ModelPolicy
    ): Layer.Layer<OpenRouter> =>
      OpenRouter.layer(settings, policy).pipe(
        Layer.provide(
          Layer.succeed(
            HttpClient.HttpClient,
            HttpClient.make((request) => Effect.sync(() => HttpClientResponse.fromWeb(request, respond(request))))
          )
        )
      )
  )
}
