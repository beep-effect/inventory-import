import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Tracer from "effect/Tracer"

import type { OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelAnswered, ModelId, ModelPrompt, ModelStatus, ModelUsage } from "@beep/openrouter/OpenRouterModel"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import { ModelQuestion } from "@inventory/catalog-domain/Answer/values/ModelQuestion.value"
import { AnswererOpenRouter, askModel } from "@inventory/catalog-host/Model"
import { Invariant } from "@inventory/kernel/Invariant"

class Greeting extends S.Opaque<Greeting, { readonly brand: unique symbol }>()(
  S.Struct({ greeting: S.String }).annotate({ description: "A greeting from the test model" })
) {}

export interface RouterRecordsShape {
  readonly requests: MutableRef.MutableRef<ReadonlyArray<ModelPrompt>>
  readonly spans: MutableRef.MutableRef<ReadonlyArray<Tracer.Span>>
}

class RouterRecords extends Context.Service<RouterRecords, RouterRecordsShape>()(
  "@inventory/catalog-host/test/Answerer.test/RouterRecords"
) {}

const router = Layer.syncContext(() => {
  const requests = MutableRef.make<ReadonlyArray<ModelPrompt>>([])
  const spans = MutableRef.make<ReadonlyArray<Tracer.Span>>([])
  const status: OpenRouterShape["status"] = ModelStatus.cases.On.make({
    model: ModelId.make("test/first"),
    fallbackModels: [ModelId.make("test/fallback")]
  })
  const generateObject: OpenRouterShape["generateObject"] = dual(
    2,
    Effect.fnUntraced(function* <Value>(
      self: ModelPrompt,
      schema: S.Codec<Value, Record<string, unknown>>
    ): Effect.fn.Return<
      {
        readonly value: Value
        readonly answered: ModelAnswered
      },
      Cause.NoSuchElementError | S.SchemaError
    > {
      const span = yield* Effect.currentSpan
      MutableRef.update(requests, A.append(self))
      MutableRef.update(spans, A.append(span))
      const value = yield* S.decodeEffect(schema)({ greeting: "Hello" })
      return {
        value,
        answered: ModelAnswered.make({
          model: "test/fallback",
          fallback: true,
          usage: ModelUsage.make({ inputTokens: 2, outputTokens: 1, costMicroUsd: O.none() })
        })
      }
    }, Effect.orDie)
  )
  return Context.make(OpenRouter, OpenRouter.of({ status, generateObject })).pipe(
    Context.add(RouterRecords, { requests, spans })
  )
})

layer(AnswererOpenRouter.pipe(Layer.provideMerge(router)), { buildPerTest: true })(
  "the catalog's model request",
  (it) => {
    it.effect(
      "passes equivalent prompt options and records the same span attributes at both entry points",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable, OpenRouter | Answerer | RouterRecords> {
        const { requests, spans } = yield* RouterRecords
        expect([MutableRef.get(requests), MutableRef.get(spans)]).toEqual([[], []])
        const driver = yield* OpenRouter
        const answerer = yield* Answerer
        const fields = { name: "greeting", prompt: "Say hello." }
        const supplied = { system: "Be concise.", maxOutputTokens: 15 }
        const decoded = { system: O.some(supplied.system), maxOutputTokens: O.some(supplied.maxOutputTokens) }
        const absent = { system: O.none(), maxOutputTokens: O.none() }
        const flatAbsent = yield* askModel(driver, { ...fields, schema: Greeting })
        const domainAbsent = yield* answerer.ask(ModelQuestion.make({ ...fields, ...absent }), Greeting)
        const flatPresent = yield* askModel(driver, { ...fields, ...supplied, schema: Greeting })
        const domainPresent = yield* answerer.ask(ModelQuestion.make({ ...fields, ...decoded }), Greeting)
        const expected = {
          value: Greeting.make({ greeting: "Hello" }),
          answeredBy: AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "test/fallback", fallback: true })
        }
        expect([flatAbsent, domainAbsent, flatPresent, domainPresent]).toEqual([expected, expected, expected, expected])
        expect(MutableRef.get(requests)).toEqual([
          { ...fields, ...absent },
          { ...fields, ...absent },
          { ...fields, ...decoded },
          { ...fields, ...decoded }
        ])
        expect(answerer.status).toBe("on")
        expect(
          A.map(MutableRef.get(spans), (span) => [
            span.name,
            span.attributes.get("app.ai.prompt"),
            span.attributes.get("app.ai.answered_by"),
            span.attributes.get("app.outcome")
          ])
        ).toEqual(A.makeBy(4, () => ["Model.ask", "greeting", "Model", "Ok"]))
      })
    )
    it.effect(
      "names a question the model's prompt refuses as a defect at both entry points, and sends nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable, OpenRouter | Answerer | RouterRecords> {
        const { requests } = yield* RouterRecords
        const driver = yield* OpenRouter
        const answerer = yield* Answerer
        // A question's own schema takes a name with a hyphen; the model's prompt takes letters, digits and "_" only.
        const name = "not-a-name"
        const died = (effect: Effect.Effect<unknown, AiUnavailable>) =>
          effect.pipe(
            Effect.as<unknown>("answered"),
            Effect.catchDefect((defect) => Effect.succeed(defect))
          )
        const flat = yield* died(askModel(driver, { name, prompt: "Say hello.", schema: Greeting }))
        const domain = yield* died(
          answerer.ask(
            ModelQuestion.make({ name, prompt: "Say hello.", system: O.none(), maxOutputTokens: O.none() }),
            Greeting
          )
        )
        expect([flat, domain]).toEqual([
          Invariant.make({ message: `askModel: the question "${name}" did not read as the model's prompt` }),
          Invariant.make({ message: `Answerer.ask: the question "${name}" did not read as the model's prompt` })
        ])
        expect(MutableRef.get(requests)).toEqual([])
      })
    )
    it.effect(
      "starts a second layer with no recorded requests or spans",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, RouterRecords> {
        const { requests, spans } = yield* RouterRecords
        expect([MutableRef.get(requests), MutableRef.get(spans)]).toEqual([[], []])
      })
    )
  }
)
