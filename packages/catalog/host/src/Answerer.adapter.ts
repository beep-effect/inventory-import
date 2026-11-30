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
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as S from "effect/Schema"

import * as Span from "@beep/observability/Span"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import { ModelAnswered, ModelPrompt, ModelStatus } from "@beep/openrouter/OpenRouterModel"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { AnswererShape } from "@inventory/catalog-domain/Answer/Answerer.port"
import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
import { ModelAvailability } from "@inventory/catalog-domain/values/ModelAvailability.value"

/** A schema a model answers with: an object on the wire, decoded with no services. */
type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

/** A structured answer, and which model gave it (the screen says which one answered). */
export interface AiAnswer<A> {
  readonly value: A
  readonly answeredBy: AnsweredBy.Model
}

/** True when a model can be asked; with none, a feature goes straight to its rules and takes no call. */
export const modelIsOn = (status: ModelStatus): boolean =>
  ModelStatus.match(status, { on: () => true, off: () => false })

/** Who answered, in the contract's words. */
export const answeredByModel = (answered: ModelAnswered): AiAnswer<unknown>["answeredBy"] =>
  AnsweredBy.cases.Model.make({ provider: "openrouter", model: answered.model, fallback: answered.fallback })

/** A failure as the contract words it: the trouble, its sentence (`modelSentences`), and whether trying again helps. */
export const aiUnavailableOf = (error: ModelUnavailable): AiUnavailable =>
  aiUnavailable({ kind: error.trouble, retryable: error.retryable })

/** What a model is asked through `askModel`: the question, the schema its answer decodes through, and its limits. */
export interface AskOptions<Sc extends AnswerSchema> {
  readonly name: string
  readonly prompt: string
  readonly system?: string
  readonly schema: Sc
  readonly maxOutputTokens?: number
}

/** One structured answer from the model, worded for the contract. Pass a `S.Struct`: models answer with an object. */
export const askModel: {
  <Sc extends AnswerSchema>(
    options: AskOptions<Sc>
  ): (self: OpenRouter["Service"]) => Effect.Effect<AiAnswer<Sc["Type"]>, AiUnavailable>
  <Sc extends AnswerSchema>(
    self: OpenRouter["Service"],
    options: AskOptions<Sc>
  ): Effect.Effect<AiAnswer<Sc["Type"]>, AiUnavailable>
} = dual(
  2,
  // Its span says which of our fixed prompts was asked and who answered. Never the prompt's text or the answer.
  Effect.fn("Model.ask")(
    function* <Sc extends AnswerSchema>(
      self: OpenRouter["Service"],
      options: AskOptions<Sc>
    ): Effect.fn.Return<AiAnswer<Sc["Type"]>, AiUnavailable> {
      const prompt = ModelPrompt.make({
        name: options.name,
        prompt: options.prompt,
        system: O.fromUndefinedOr(options.system),
        maxOutputTokens: O.fromUndefinedOr(options.maxOutputTokens)
      })
      const answer = yield* self.generateObject(prompt, options.schema).pipe(Effect.mapError(aiUnavailableOf))
      const result: AiAnswer<Sc["Type"]> = { value: answer.value, answeredBy: answeredByModel(answer.answered) }
      return result
    },
    <A, E, R>(
      effect: Effect.Effect<AiAnswer<A>, E, R>,
      _self: OpenRouter["Service"],
      options: { readonly name: string }
    ) =>
      effect.pipe(
        Span.before({ "app.ai.prompt": options.name }),
        Span.after((answer) => ({ "app.ai.answered_by": answer.answeredBy._tag })),
        Span.outcome()
      )
  )
)

/** Whether a model can be asked, in the catalog's words. */
const availabilityOf = (status: ModelStatus): ModelAvailability => (modelIsOn(status) ? "on" : "off")

/** `Answerer` on the app's model service: OpenRouter, through the driver's one retry policy. */
export const AnswererOpenRouter = Layer.effect(
  Answerer,
  Effect.gen(function* () {
    const openRouter = yield* OpenRouter
    const status: AnswererShape["status"] = availabilityOf(openRouter.status)
    const ask: AnswererShape["ask"] = dual(
      2,
      Effect.fnUntraced(function* <Sc extends AnswerSchema>(
        self: ModelQuestion,
        schema: Sc
      ): Effect.fn.Return<AiAnswer<Sc["Type"]>, AiUnavailable> {
        return yield* askModel(openRouter, {
          name: self.name,
          prompt: self.prompt,
          schema,
          ...R.getSomes({ system: self.system }),
          ...R.getSomes({ maxOutputTokens: self.maxOutputTokens })
        })
      })
    )
    return Answerer.of({ status, ask })
  })
)
