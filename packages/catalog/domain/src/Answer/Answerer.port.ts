/**
 * The model, as the catalog needs it: whether one can be asked, and one structured answer to one question. Which
 * provider answers, with which key and how often it is tried again is the host's (`AnswererOpenRouter`). The one
 * thing not to break: a feature that asks ends with `answeredByRules`, so it always answers and says who did.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import type * as Tool from "effect/ai/Tool"
import type * as Toolkit from "effect/ai/Toolkit"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AiTrouble } from "@inventory/catalog-contract/Answer/values/AiTrouble.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../internal/identity.ts"
import { ModelAvailability } from "../values/ModelAvailability.value.ts"
import type { ModelQuestion } from "./values/ModelQuestion.value.ts"

/**
 * A schema a model answers with: an object on the wire, decoded with no services.
 *
 * @category models
 */
export type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

/**
 * A structured answer, and which model gave it (the screen says which one answered).
 *
 * @category models
 */
export interface ModelAnswered<A> {
  readonly value: A
  readonly answeredBy: AnsweredBy.Model
}

const ScriptedAnswerKind = LiteralKit(["Answer", "Trouble"]).pipe(
  $I.annotate("ScriptedAnswerKind", {
    description: "Whether the model twin gives an answer or reports trouble."
  })
)

class ScriptedValue extends S.Opaque<ScriptedValue, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(ScriptedAnswerKind.Enum.Answer), value: S.Unknown }).pipe(
    $I.annotate("ScriptedValue", {
      description: "A model twin's answer before the question's schema decodes it."
    })
  )
) {}

class ScriptedTrouble extends S.Opaque<ScriptedTrouble, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(ScriptedAnswerKind.Enum.Trouble),
    trouble: AiTrouble,
    retryable: S.Boolean
  }).pipe($I.annotate("ScriptedTrouble", { description: "The trouble reported by the model twin." }))
) {}

/**
 * An answer or a model trouble supplied to the model twin.
 *
 * **Details**
 *
 * What a twin answers one question with: a value (decoded through the question's schema), or a trouble.
 *
 * @category models
 */
export const ScriptedAnswer = ScriptedAnswerKind.mapMembers(() => Tuple.make(ScriptedValue, ScriptedTrouble)).pipe(
  $I.annotate("ScriptedAnswer", { description: "An answer or a model trouble supplied to the model twin." }),
  S.toTaggedUnion("kind")
)
export type ScriptedAnswer = typeof ScriptedAnswer.Type
export declare namespace ScriptedAnswer {
  /**
   * The `ScriptedAnswer` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Answer"; readonly value: unknown }
    | { readonly kind: "Trouble"; readonly trouble: AiTrouble.Encoded; readonly retryable: boolean }
}

/**
 * What the catalog's model service does: whether a model can be asked, and one structured answer.
 *
 * @category services
 */
export interface AnswererShape {
  /** Whether a model can be asked now. */
  readonly status: ModelAvailability
  /** One structured answer, decoded through `schema`; a model that cannot answer is an `AiUnavailable`. */
  readonly ask: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Decode a scripted answer with the supplied schema)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     * import type { AnswererShape } from "@inventory/catalog-domain/Answer/Answerer.port"
     * import { Answerer, ScriptedAnswer } from "@inventory/catalog-domain/Answer/Answerer.port"
     * import { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
     *
     * const question = ModelQuestion.make({
     *   name: "suggest", prompt: "Which column holds SKU?", system: O.none(), maxOutputTokens: O.none()
     * })
     * const answerSchema = S.Struct({ column: S.Int })
     * const scripted = Answerer.scripted({
     *   model: "example", answers: [ScriptedAnswer.cases.Answer.make({ value: { column: 2 } })]
     * })
     * const program = Effect.gen(function* () {
     *   const service: AnswererShape = yield* Answerer
     *   return yield* service.ask(answerSchema)(question)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(scripted)))
     *
     * after.value.column + 1 // => 3
     * ```
     */
    <Sc extends AnswerSchema>(
      schema: Sc
    ): (self: ModelQuestion) => Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Decode a scripted answer with the supplied schema)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     * import type { AnswererShape } from "@inventory/catalog-domain/Answer/Answerer.port"
     * import { Answerer, ScriptedAnswer } from "@inventory/catalog-domain/Answer/Answerer.port"
     * import { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
     *
     * const question = ModelQuestion.make({
     *   name: "suggest", prompt: "Which column holds SKU?", system: O.none(), maxOutputTokens: O.none()
     * })
     * const answerSchema = S.Struct({ column: S.Int })
     * const scripted = Answerer.scripted({
     *   model: "example", answers: [ScriptedAnswer.cases.Answer.make({ value: { column: 2 } })]
     * })
     * const program = Effect.gen(function* () {
     *   const service: AnswererShape = yield* Answerer
     *   return yield* service.ask(question, answerSchema)
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(scripted)))
     *
     * after.value.column + 1 // => 3
     * ```
     */
    <Sc extends AnswerSchema>(
      self: ModelQuestion,
      schema: Sc,
      toolkit?: Toolkit.WithHandler<Record<string, Tool.Any>>
    ): Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
  }
}

/**
 * The model service of the catalog.
 *
 * @category services
 */
export class Answerer extends Context.Service<Answerer, AnswererShape>()($I.id("Answerer")) {
  /** A twin with no model: `status` is no key, and asking it anyway is the trouble "no key". */
  static readonly off: Layer.Layer<Answerer> = Layer.sync(Answerer, () => {
    const status: AnswererShape["status"] = "NoKey"
    const ask: AnswererShape["ask"] = dual<
      AnswererShape["ask"],
      (self: ModelQuestion, schema: AnswerSchema) => Effect.Effect<never, AiUnavailable>
    >(
      2,
      Effect.fnUntraced(function* (): Effect.fn.Return<never, AiUnavailable> {
        return yield* aiUnavailable({ kind: "NoKey", retryable: false })
      })
    )
    return Answerer.of({ status, ask })
  })

  /**
   * A twin that answers from a script, one entry per question in order, as the model named `model`. An answer that
   * does not fit the question's schema is the trouble "bad answer", as a real model's is; past the script's end it
   * is "down".
   */
  static readonly scripted = (input: {
    readonly model: string
    readonly answers: ReadonlyArray<ScriptedAnswer>
  }): Layer.Layer<Answerer> =>
    Layer.effect(
      Answerer,
      Effect.gen(function* () {
        const left = yield* Ref.make(input.answers)
        const status: AnswererShape["status"] = "On"
        const ask: AnswererShape["ask"] = dual(
          2,
          Effect.fnUntraced(function* <Sc extends AnswerSchema>(
            _self: ModelQuestion,
            schema: Sc
          ): Effect.fn.Return<ModelAnswered<Sc["Type"]>, AiUnavailable> {
            const script = yield* Ref.getAndUpdate(left, (answers) => A.drop(answers, 1))
            const next = O.fromUndefinedOr(script[0])
            if (O.isNone(next)) return yield* aiUnavailable({ kind: "Down", retryable: true })
            if (ScriptedAnswer.guards.Trouble(next.value)) {
              return yield* aiUnavailable({ kind: next.value.trouble, retryable: next.value.retryable })
            }
            const value: Sc["Type"] = yield* S.decodeUnknownEffect(schema)(next.value.value).pipe(
              Effect.mapError(() => aiUnavailable({ kind: "BadAnswer", retryable: true }))
            )
            const answered: ModelAnswered<Sc["Type"]> = {
              value,
              answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: input.model, fallback: false })
            }
            return answered
          })
        )
        return Answerer.of({ status, ask })
      })
    )
}

/**
 * The last step of every feature: when no model could answer, the caller's non-AI result, marked as the rules' answer
 * with the reason, so the screen can say which one answered.
 *
 * @category combinators
 */
export const answeredByRules =
  <B>(rules: (error: AiUnavailable) => B) =>
  <A, R>(
    self: Effect.Effect<ModelAnswered<A>, AiUnavailable, R>
  ): Effect.Effect<{ readonly value: A | B; readonly answeredBy: AnsweredBy }, never, R> =>
    self.pipe(
      Effect.map((answer): { readonly value: A | B; readonly answeredBy: AnsweredBy } => answer),
      Effect.catchTag("AiUnavailable", (error) =>
        Effect.succeed({ value: rules(error), answeredBy: AnsweredBy.cases.Rules.make({ reason: error.reason }) })
      )
    )
