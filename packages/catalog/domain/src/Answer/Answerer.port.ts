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

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import type { AiTrouble } from "@inventory/catalog-contract/Answer/values/AiTrouble.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { ModelAvailability } from "../values/ModelAvailability.value.ts"

/** One question for the model: what it is asked, under what name it is traced, and how long its answer may be. */
export class ModelQuestion extends S.Opaque<ModelQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isMinLength(1), S.isMaxLength(40)).pipe(
      S.annotateKey({ description: "What the call is, in one word, for its trace", examples: ["suggest"] })
    ),
    prompt: S.String.pipe(S.annotateKey({ description: "What the model is asked" })),
    system: S.Option(S.String).pipe(
      S.annotateKey({ description: "What the model is told about its job; none for none" })
    ),
    maxOutputTokens: S.Option(S.Int).pipe(
      S.annotateKey({ description: "The longest answer it may give; none for the provider's own limit" })
    )
  }).annotate({ identifier: "ModelQuestion", description: "One question for the model" })
) {}
/** `ModelQuestion` on the wire. */
export declare namespace ModelQuestion {
  export interface Encoded {
    readonly name: string
    readonly prompt: string
    readonly system: O.Option<string>
    readonly maxOutputTokens: O.Option<number>
  }
}

/** A schema a model answers with: an object on the wire, decoded with no services. */
export type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

/** A structured answer, and which model gave it (the screen says which one answered). */
export interface ModelAnswered<A> {
  readonly value: A
  readonly answeredBy: AnsweredBy.Model
}

/** What a twin answers one question with: a value (decoded through the question's schema), or a trouble. */
export type ScriptedAnswer =
  | { readonly kind: "answer"; readonly value: unknown }
  | { readonly kind: "trouble"; readonly trouble: AiTrouble; readonly retryable: boolean }

/** What the catalog's model service does: whether a model can be asked, and one structured answer. */
export interface AnswererShape {
  /** Whether a model can be asked now. */
  readonly status: ModelAvailability
  /** One structured answer, decoded through `schema`; a model that cannot answer is an `AiUnavailable`. */
  readonly ask: {
    <Sc extends AnswerSchema>(
      schema: Sc
    ): (self: ModelQuestion) => Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
    <Sc extends AnswerSchema>(self: ModelQuestion, schema: Sc): Effect.Effect<ModelAnswered<Sc["Type"]>, AiUnavailable>
  }
}

/** The model service of the catalog. */
export class Answerer extends Context.Service<Answerer, AnswererShape>()(
  "@inventory/catalog-domain/Answer/Answerer.port/Answerer"
) {
  /** A twin with no model: `status` is off, and asking it anyway is the trouble "no key". */
  static readonly off: Layer.Layer<Answerer> = Layer.sync(Answerer, () => {
    const status: AnswererShape["status"] = "off"
    const ask: AnswererShape["ask"] = dual<
      AnswererShape["ask"],
      (self: ModelQuestion, schema: AnswerSchema) => Effect.Effect<never, AiUnavailable>
    >(
      2,
      Effect.fnUntraced(function* (): Effect.fn.Return<never, AiUnavailable> {
        return yield* aiUnavailable({ kind: "noKey", retryable: false })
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
        const status: AnswererShape["status"] = "on"
        const ask: AnswererShape["ask"] = dual(
          2,
          Effect.fnUntraced(function* <Sc extends AnswerSchema>(
            _self: ModelQuestion,
            schema: Sc
          ): Effect.fn.Return<ModelAnswered<Sc["Type"]>, AiUnavailable> {
            const script = yield* Ref.getAndUpdate(left, (answers) => A.drop(answers, 1))
            const next = O.fromUndefinedOr(script[0])
            if (O.isNone(next)) return yield* aiUnavailable({ kind: "down", retryable: true })
            if (next.value.kind === "trouble") {
              return yield* aiUnavailable({ kind: next.value.trouble, retryable: next.value.retryable })
            }
            const value: Sc["Type"] = yield* S.decodeUnknownEffect(schema)(next.value.value).pipe(
              Effect.mapError(() => aiUnavailable({ kind: "badAnswer", retryable: true }))
            )
            const answered: ModelAnswered<Sc["Type"]> = {
              value,
              answeredBy: AnsweredBy.cases.Model.make({ provider: "openrouter", model: input.model, fallback: false })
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
