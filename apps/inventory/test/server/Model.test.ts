/**
 * Where the app meets the model (src/server/Model.layer.ts): the settings decide what will answer and the status says so in
 * the contract's words; a model's answer names who gave it; every failure reaches the screen as one of the five
 * sentences, never the provider's own words; and with no model the feature's rules answer. The driver's own rules
 * (retries, timeouts, a bad answer asked once) are tested in packages/drivers/openrouter.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as S from "effect/Schema"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { OpenRouter } from "@beep/openrouter/OpenRouter"

import { AiUnavailable, modelSentences } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { answeredByRules } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { AiAnswer } from "@inventory/catalog-host/Model"
import { askModel } from "@inventory/catalog-host/Model"

import { aiStatusOf, modelLayer } from "../../src/server/Model.layer.ts"
import { settingsLayer } from "./support/app.ts"

class Greeting extends S.Opaque<Greeting, { readonly brand: unique symbol }>()(S.Struct({ greeting: S.String })) {}
const ask = OpenRouter.pipe(
  Effect.flatMap((openRouter) => askModel(openRouter, { name: "greeting", prompt: "Say hello.", schema: Greeting }))
)

const keyed = {
  AI_MODEL: "anthropic/claude-haiku-5.5",
  AI_FALLBACK_MODELS: " google/gemini-3.8-flash , ",
  OPENROUTER_API_KEY: "test-key-not-a-real-key"
}

const sent = MutableRef.make<ReadonlyArray<string>>([])

/** OpenRouter answering every request with `status` and `body`, recording what was sent. */
const openRouterAnswering: {
  (body: string): (status: number) => Layer.Layer<HttpClient.HttpClient>
  (status: number, body: string): Layer.Layer<HttpClient.HttpClient>
} = dual(2, (status: number, body: string): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.sync(() => {
        if (request.body instanceof HttpBody.Uint8Array) {
          const text = new TextDecoder().decode(request.body.body)
          MutableRef.update(sent, (all) => [...all, text])
        }
        return HttpClientResponse.fromWeb(
          request,
          new Response(body, { status, headers: { "content-type": "application/json" } })
        )
      })
    )
  )
)

const fromFallback = `{"id":"gen-1","model":"google/gemini-3.8-flash","created":1,"object":"chat.completion",
  "system_fingerprint":null,"choices":[{"index":0,"finish_reason":"stop",
  "message":{"role":"assistant","content":"{\\"greeting\\":\\"Hello from the fallback\\"}"}}],
  "usage":{"prompt_tokens":10,"completion_tokens":5,"total_tokens":15,"cost":0.00002}}`

const modelOn: {
  (body: string, settings: Record<string, string>): (status: number) => Layer.Layer<OpenRouter>
  (status: number, body: string, settings: Record<string, string>): Layer.Layer<OpenRouter>
} = dual(3, (status: number, body: string, settings: Record<string, string>): Layer.Layer<OpenRouter> =>
  modelLayer({ production: false }).pipe(
    Layer.provide(openRouterAnswering(status, body)),
    Layer.provide(settingsLayer(settings))
  )
)

describe("the model, as the app sees it", () => {
  layer(modelOn(200, "{}", { AI_MODEL: "test/model" }))("with no key", (it) => {
    it.effect(
      "reports itself off and why, fails with the noKey sentence, and the rules answer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiAnswer<Greeting>, OpenRouter> {
        const openRouter = yield* OpenRouter
        const status = aiStatusOf(openRouter.status)
        expect([status.available, status.provider, status.reason]).toEqual([
          false,
          "none",
          "AI suggestions are off: no AI key is set."
        ])
        const error = yield* ask.pipe(Effect.flip)
        expect(S.is(AiUnavailable)(error)).toBe(true)
        expect([error.kind, error.retryable, error.reason]).toEqual(["NoKey", false, modelSentences.NoKey])
        const ruled = yield* ask.pipe(answeredByRules(() => ({ greeting: "Hello (from the rules)" })))
        expect(ruled).toEqual({
          value: { greeting: "Hello (from the rules)" },
          answeredBy: AnsweredBy.cases.Rules.make({ reason: modelSentences.NoKey })
        })
      })
    )
  })

  layer(modelOn(200, "{}", { ...keyed, OPENROUTER_API_KEY: "   " }))("a blank key", (it) => {
    it.effect(
      "is no key: AI is off and says why",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OpenRouter> {
        const openRouter = yield* OpenRouter
        const status = aiStatusOf(openRouter.status)
        expect([status.available, status.provider, status.reason]).toEqual([
          false,
          "none",
          "AI suggestions are off: no AI key is set."
        ])
      })
    )
  })

  layer(modelOn(200, "{}", { ...keyed, AI_ENABLED: "false" }))("AI_ENABLED=false", (it) => {
    it.effect(
      "turns AI off even with a key set, and says so",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OpenRouter> {
        const status = aiStatusOf((yield* OpenRouter).status)
        expect([status.available, status.reason]).toEqual([
          false,
          "AI suggestions are off: AI_ENABLED is set to false."
        ])
      })
    )
  })

  // Turning AI off wins over a missing key: the person is told AI is off, never asked for a key.
  layer(modelOn(200, "{}", { AI_MODEL: "test/model", AI_ENABLED: "false" }))("AI_ENABLED=false and no key", (it) => {
    it.effect(
      "says AI is turned off, fails with the off sentence, and the rules answer with it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiAnswer<Greeting>, OpenRouter> {
        const status = aiStatusOf((yield* OpenRouter).status)
        expect([status.available, status.reason]).toEqual([
          false,
          "AI suggestions are off: AI_ENABLED is set to false."
        ])
        const error = yield* ask.pipe(Effect.flip)
        expect([error.kind, error.retryable, error.reason]).toEqual([
          "Off",
          false,
          "AI is turned off, so the model was not asked. Everything else works without it."
        ])
        const ruled = yield* ask.pipe(answeredByRules(() => ({ greeting: "Hello (from the rules)" })))
        expect(ruled.answeredBy).toEqual(AnsweredBy.cases.Rules.make({ reason: modelSentences.Off }))
      })
    )
  })

  layer(modelOn(200, fromFallback, keyed))("OpenRouter with a fallback model", (it) => {
    it.effect(
      "is sent the models list, and the answer names the fallback that answered",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiUnavailable, OpenRouter> {
        const status = aiStatusOf((yield* OpenRouter).status)
        expect(A.map(status.routes, (route) => [route.provider, route.model, route.fallbackModels])).toEqual([
          ["OpenRouter", "anthropic/claude-haiku-5.5", ["google/gemini-3.8-flash"]]
        ])
        expect(status.reason).toBe(
          "Answers come from OpenRouter (anthropic/claude-haiku-5.5, then google/gemini-3.8-flash); then the non-AI path."
        )
        const answer = yield* ask
        expect(answer.value.greeting).toBe("Hello from the fallback")
        expect(MutableRef.get(sent)[0]).toContain('"models":["anthropic/claude-haiku-5.5","google/gemini-3.8-flash"]')
        expect(answer.answeredBy).toEqual(
          AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "google/gemini-3.8-flash", fallback: true })
        )
      })
    )
  })

  layer(modelOn(402, '{"error":{"code":402,"message":"Insufficient credits"}}', keyed))("an empty credit", (it) => {
    it.effect(
      "is refused, worded as the refused sentence, not retried",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiAnswer<Greeting>, OpenRouter> {
        const error = yield* ask.pipe(Effect.flip)
        expect([error.kind, error.retryable, error.reason]).toEqual(["Refused", false, modelSentences.Refused])
      })
    )
  })

  layer(modelOn(400, '{"error":{"code":400,"message":"upstream exploded"}}', keyed))("a provider's own words", (it) => {
    it.effect(
      "never reach the error a screen shows",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, AiAnswer<Greeting>, OpenRouter> {
        const error = yield* ask.pipe(Effect.flip)
        expect(error.kind).toBe("Down")
        expect(Formatter.format(error)).not.toContain("upstream exploded")
      })
    )
  })
})
