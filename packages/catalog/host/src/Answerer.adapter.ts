/**
 * Asking the model, as the catalog's features do: one call through the one retry policy, its answer decoded through a
 * schema, and who answered said in the contract's words. `AnswererOpenRouter` is the catalog's `Answerer` on it.
 * The one thing a reader must not break: model requests use the driver's retry policy through `OpenRouter`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import * as Span from "@beep/observability/Span"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import { ModelAnswered, ModelPrompt, ModelStatus, OffReason } from "@beep/openrouter/OpenRouterModel"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { AnswererShape } from "@inventory/catalog-domain/Answer/Answerer.port"
import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"

import { $I } from "./internal/identity.ts"
import { ownValue } from "./internal/ownValue.ts"

/** A schema a model answers with: an object on the wire, decoded with no services. */
type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

const aiAnswer = <A>(codec: S.Codec<A, Record<string, unknown>>) => {
  class Answer extends S.Opaque<Answer, { readonly brand: unique symbol }>()(
    S.Struct({ value: S.toType(codec), answeredBy: AnsweredBy.cases.Model }).pipe(
      $I.annotate("Answer", {
        description: "A structured answer and the model that gave it"
      })
    )
  ) {}
  return Answer
}

/**
 * A structured answer, and which model gave it (the screen says which one answered).
 *
 * @category models
 */
export type AiAnswer<A> = ReturnType<typeof aiAnswer<A>>["Type"]

/**
 * True when a model can be asked; with none, a feature goes straight to its rules and takes no call.
 *
 * @category predicates
 */
export const modelIsOn = (status: ModelStatus): boolean => ModelStatus.guards.On(status)

/**
 * Who answered, in the contract's words.
 *
 * @category getters
 */
export const answeredByModel = (answered: ModelAnswered): AiAnswer<unknown>["answeredBy"] =>
  AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: answered.model, fallback: answered.fallback })

/**
 * A failure as the contract words it: the trouble, its sentence (`modelSentences`), and whether trying again helps.
 *
 * @category constructors
 */
export const aiUnavailableOf = (error: ModelUnavailable): AiUnavailable =>
  aiUnavailable({ kind: error.trouble, retryable: error.retryable })

/**
 * What a model is asked through `askModel`: the question, the schema its answer decodes through, and its limits.
 *
 * @category models
 */
export type AskOptions<Sc extends AnswerSchema> = ModelPrompt.Encoded & { readonly schema: Sc }

// Its span says which of our fixed prompts was asked and who answered. Never the prompt's text or the answer.
const requestAnswer = Effect.fn("Model.ask")(
  function* <Sc extends AnswerSchema>(request: {
    readonly router: OpenRouter["Service"]
    readonly name: string
    readonly prompt: Effect.Effect<ModelPrompt>
    readonly schema: Sc
  }): Effect.fn.Return<AiAnswer<Sc["Type"]>, AiUnavailable> {
    const { router, prompt, schema } = request
    const question = yield* prompt
    const answer = yield* router.generateObject(question, schema).pipe(Effect.mapError(aiUnavailableOf))
    return aiAnswer<Sc["Type"]>(schema).make({ value: answer.value, answeredBy: answeredByModel(answer.answered) })
  },
  <A, E, R>(effect: Effect.Effect<AiAnswer<A>, E, R>, request: { readonly name: string }) =>
    effect.pipe(
      Span.before({ "app.ai.prompt": request.name }),
      Span.after((answer) => ({ "app.ai.answered_by": answer.answeredBy._tag })),
      Span.outcome()
    )
)

/**
 * One structured answer from the model, worded for the contract. Pass a `S.Struct`: models answer with an object.
 *
 * @category programs
 */
export const askModel: {
  /**
   * Data-last. Supply the options before the input.
   *
   * **Example** (Reporting a missing provider key)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { OpenRouter } from "@beep/openrouter/OpenRouter"
   * import { ModelId } from "@beep/openrouter/OpenRouterModel"
   * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
   * import { askModel } from "@inventory/catalog-host/Model"
   *
   * const options = { name: "greeting", prompt: "Say hello.", schema: S.Struct({ greeting: S.String }) }
   * const refusal = Effect.gen(function* () {
   *   const driver = yield* OpenRouter
   *   return yield* Effect.flip(askModel(options)(driver))
   * })
   * const offline = OpenRouterTest.off("NoKey", ModelId.make("scripted/primary"))
   * const result = await Effect.runPromise(refusal.pipe(Effect.provide(offline)))
   * result.kind // => "NoKey"
   * result.retryable // => false
   * ```
   */
  <Sc extends AnswerSchema>(
    options: AskOptions<Sc>
  ): (self: OpenRouter["Service"]) => Effect.Effect<AiAnswer<Sc["Type"]>, AiUnavailable>
  /**
   * Data-first. Supply both arguments together.
   *
   * **Example** (Reporting a disabled model)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { OpenRouter } from "@beep/openrouter/OpenRouter"
   * import { ModelId } from "@beep/openrouter/OpenRouterModel"
   * import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
   * import { askModel } from "@inventory/catalog-host/Model"
   *
   * const options = { name: "greeting", prompt: "Say hello.", schema: S.Struct({ greeting: S.String }) }
   * const refusal = Effect.gen(function* () {
   *   const driver = yield* OpenRouter
   *   return yield* Effect.flip(askModel(driver, options))
   * })
   * const offline = OpenRouterTest.off("Disabled", ModelId.make("scripted/primary"))
   * const result = await Effect.runPromise(refusal.pipe(Effect.provide(offline)))
   * result.kind // => "Off"
   * result.retryable // => false
   * ```
   */
  <Sc extends AnswerSchema>(
    self: OpenRouter["Service"],
    options: AskOptions<Sc>
  ): Effect.Effect<AiAnswer<Sc["Type"]>, AiUnavailable>
} = dual(2, <Sc extends AnswerSchema>(self: OpenRouter["Service"], options: AskOptions<Sc>) =>
  requestAnswer({
    router: self,
    name: options.name,
    prompt: S.decodeEffect(ModelPrompt)(options).pipe(
      ownValue(`askModel: the question "${options.name}" did not read as the model's prompt`)
    ),
    schema: options.schema
  })
)

/**
 * `Answerer` on the app's model service: OpenRouter, through the driver's one retry policy.
 *
 * @category layers
 */
export const AnswererOpenRouter = Layer.effect(
  Answerer,
  Effect.gen(function* () {
    const openRouter = yield* OpenRouter
    const status: AnswererShape["status"] = ModelStatus.match(openRouter.status, {
      On: () => "On" as const,
      Off: ({ why }) => OffReason.match(why, { NoKey: () => "NoKey" as const, Disabled: () => "Off" as const })
    })
    const ask: AnswererShape["ask"] = dual(
      2,
      Effect.fnUntraced(function* <Sc extends AnswerSchema>(
        self: ModelQuestion,
        schema: Sc
      ): Effect.fn.Return<AiAnswer<Sc["Type"]>, AiUnavailable> {
        return yield* requestAnswer({
          router: openRouter,
          name: self.name,
          prompt: ModelPrompt.makeEffect(self).pipe(
            ownValue(`Answerer.ask: the question "${self.name}" did not read as the model's prompt`)
          ),
          schema
        })
      })
    )
    return Answerer.of({ status, ask })
  })
)
