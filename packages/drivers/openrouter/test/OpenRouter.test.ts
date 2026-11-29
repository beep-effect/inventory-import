/**
 * The model path's rules, with no key and no spend: an answer is decoded and says who gave it; a transient failure is
 * tried again within the policy and a bad answer never is; each attempt and the whole call are bounded in time; AI
 * off makes no request; and what OpenRouter is sent, and how its statuses map, through its real client.
 *
 * @packageDocumentation
 */
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import { describe, expect, it, layer } from "@effect/vitest"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelId, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import type { ScriptedReply } from "@beep/openrouter/OpenRouterTest"

import { $OpenrouterId } from "../src/internal/identity.ts"
import { ask } from "../src/internal/plan.ts"

const $I = $OpenrouterId.create("test/OpenRouter")

class Greeting extends S.Opaque<Greeting, { readonly brand: unique symbol }>()(
  S.Struct({ greeting: S.String.pipe(S.annotateKey({ description: "The words used to greet the reader" })) }).pipe(
    $I.annoteSchema("Greeting", { description: "A greeting returned by the model" })
  )
) {}

class Quantity extends S.Opaque<Quantity, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.NumberFromString.check(S.isInt()).pipe(
      S.annotateKey({ description: "The count reported as text on the wire" })
    )
  }).pipe($I.annoteSchema("Quantity", { description: "A model's count decoded as an integer" }))
) {}

const model = ModelId.make("scripted/primary")
const prompt = ModelPrompt.make({ name: "greeting", prompt: "Say hello." })
const fast = ModelPolicy.make({ backoff: Duration.zero })
const greetingText = S.encodeEffect(S.fromJsonString(Greeting))
const hello: ScriptedReply = {
  text: Effect.runSync(greetingText(Greeting.make({ greeting: "Hello" }))),
  modelId: O.none()
}
const hi: ScriptedReply = {
  text: Effect.runSync(greetingText(Greeting.make({ greeting: "Hi" }))),
  modelId: O.none()
}
const fallbackModel = ModelId.make("scripted/backup")
const networkError = (reason: AiError.NetworkError["reason"]) =>
  AiError.NetworkError.make({ reason, method: "POST", url: "https://example.invalid" })
const attemptError = (reason: AiError.AiError["reason"]) =>
  AiError.make({ module: "test", method: "generateText", reason })
const busy = () => AiError.make({ module: "test", method: "generateText", reason: AiError.RateLimitError.make({}) })
const refused = () =>
  AiError.make({
    module: "test",
    method: "generateText",
    reason: AiError.AuthenticationError.make({ kind: "InvalidKey" })
  })

const greet = OpenRouter.pipe(Effect.flatMap((openRouter) => pipe(prompt, openRouter.generateObject(Greeting))))
const failure = greet.pipe(Effect.flip)

describe("a scripted model", () => {
  {
    const run = OpenRouterTest.scripted([hello], { model, fallbackModels: [], policy: ModelPolicy.default })
    const calls = run.calls
    layer(run.layer)("an answer", (it) => {
      it.effect("is decoded and names the model that gave it", () =>
        Effect.gen(function* () {
          const answer = yield* greet
          expect(answer.value).toEqual({ greeting: "Hello" })
          expect(answer.answered.model).toBe("scripted/primary")
          expect(answer.answered.usage.inputTokens).toBe(0)
          expect(answer.answered.usage.outputTokens).toBe(0)
          expect(answer.answered.fallback).toBe(false)
          expect(calls()).toBe(1)
        })
      )
    })
  }

  {
    const text = Effect.runSync(S.encodeEffect(S.fromJsonString(Quantity))(Quantity.make({ count: 42 })))
    const run = OpenRouterTest.scripted([{ text, modelId: O.none() }], { model, fallbackModels: [], policy: fast })
    layer(run.layer)("a transforming caller schema", (it) => {
      it.effect("returns the integer decoded from the wire string", () =>
        Effect.gen(function* () {
          const openRouter = yield* OpenRouter
          const answer = yield* openRouter.generateObject(prompt, Quantity)
          expect(answer.value.count).toBe(42)
        })
      )
    })
  }

  for (const [reported, expected, fallback] of [
    ["", model, false],
    [Str.repeat(200)("x"), Str.repeat(200)("x"), false],
    [Str.repeat(201)("x"), model, false],
    ["scripted/backup-2026", "scripted/backup-2026", true]
  ] as const) {
    const run = OpenRouterTest.scripted([{ ...hi, modelId: O.some(reported) }], {
      model,
      fallbackModels: [fallbackModel],
      policy: fast
    })
    layer(run.layer)(`a reported model of length ${reported.length}`, (it) => {
      it.effect("chooses the model and fallback flag from usable metadata", () =>
        Effect.gen(function* () {
          const answer = yield* greet
          expect(answer.answered).toMatchObject({ model: expected, fallback })
        })
      )
    })
  }

  it.effect("reports the primary when the provider omits model metadata", () =>
    Effect.gen(function* () {
      const languageModel = yield* LanguageModel.make({
        generateText: () => Effect.succeed([{ type: "text", text: hello.text }]),
        streamText: () => Stream.empty
      })
      const answer = yield* ask({
        models: Context.make(LanguageModel.LanguageModel, languageModel),
        model,
        fallbackModels: [fallbackModel],
        policy: fast,
        prompt,
        schema: Greeting,
        withConfig: identity,
        sanitizeDetail: identity
      })
      expect(answer.answered).toMatchObject({ model, fallback: false })
    })
  )

  {
    const run = OpenRouterTest.scripted([busy(), hello, hi], { model, fallbackModels: [], policy: fast })
    const play = Layer.effectDiscard(
      Effect.gen(function* () {
        const first = yield* greet
        const second = yield* greet
        expect(first.value.greeting).toBe("Hello")
        expect(second.value.greeting).toBe("Hi")
      })
    )
    const first = play.pipe(Layer.fresh, Layer.provide(Layer.fresh(run.layer)))
    const second = play.pipe(Layer.fresh, Layer.provide(Layer.fresh(run.layer)))
    layer(Layer.merge(first, second))("independent script builds", (it) => {
      it.effect("start at the same reply and count attempts across both builds", () =>
        Effect.sync(() => expect(run.calls()).toBe(6))
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([busy(), hello], { model, fallbackModels: [], policy: fast })
    const calls = run.calls
    layer(run.layer)("busy, then an answer", (it) => {
      it.effect("answers on the second attempt", () =>
        Effect.gen(function* () {
          const answer = yield* greet
          expect(answer.value.greeting).toBe("Hello")
          expect(calls()).toBe(2)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([busy()], { model, fallbackModels: [], policy: fast })
    const calls = run.calls
    layer(run.layer)("busy every time", (it) => {
      it.effect("gives up after the policy's retries, as busy", () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(S.is(ModelUnavailable)(error)).toBe(true)
          expect(error).toMatchObject({ trouble: "busy", retryable: true })
          expect(calls()).toBe(3)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([{ text: '{"wrong":1}', modelId: O.none() }, hello], {
      model,
      fallbackModels: [fallbackModel],
      policy: fast
    })
    const calls = run.calls
    layer(run.layer)("an answer that does not fit", (it) => {
      it.effect("is asked for once, and never again", () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "badAnswer", retryable: false })
          expect(calls()).toBe(1)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([refused(), hello], { model, fallbackModels: [], policy: fast })
    const calls = run.calls
    layer(run.layer)("a refused key", (it) => {
      it.effect("is not tried again", () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "refused", retryable: false })
          expect(calls()).toBe(1)
        })
      )
    })
  }

  for (const [name, reason] of [
    ["a transport failure", networkError("TransportError")],
    ["an internal provider failure", AiError.InternalProviderError.make({ description: "Provider unavailable" })]
  ] as const) {
    const run = OpenRouterTest.scripted([attemptError(reason), hello], { model, fallbackModels: [], policy: fast })
    layer(run.layer)(name, (it) => {
      it.effect("answers on the second attempt", () =>
        Effect.gen(function* () {
          const answer = yield* greet
          expect(answer.value.greeting).toBe("Hello")
          expect(run.calls()).toBe(2)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([attemptError(networkError("EncodeError")), hello], {
      model,
      fallbackModels: [fallbackModel],
      policy: fast
    })
    layer(run.layer)("a request encoding failure", (it) => {
      it.effect("stops after one attempt with a nonretryable down failure", () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "down", retryable: false })
          expect(run.calls()).toBe(1)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([{ hang: true }, hello], {
      model,
      fallbackModels: [],
      policy: ModelPolicy.default
    })
    const calls = run.calls
    layer(run.layer)("a model that never answers", (it) => {
      it.effect("is cut off by the attempt's timeout and not tried again", () =>
        Effect.gen(function* () {
          const done = yield* Deferred.make<void>()
          const fiber = yield* failure.pipe(Effect.ensuring(Deferred.succeed(done, undefined)), Effect.forkChild)
          yield* TestClock.adjust(Duration.millis(14_999))
          const completedEarly = yield* Deferred.isDone(done)
          expect(completedEarly).toBe(false)
          expect(calls()).toBe(1)
          yield* TestClock.adjust(Duration.millis(1))
          const completedOnTime = yield* Deferred.isDone(done)
          expect(completedOnTime).toBe(true)
          const error = yield* Fiber.join(fiber)
          expect(error).toMatchObject({ trouble: "down", retryable: true })
          expect(calls()).toBe(1)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([{ hang: true }], {
      model,
      fallbackModels: [],
      policy: ModelPolicy.make({ attemptTimeout: Duration.minutes(5) })
    })
    layer(run.layer)("a call longer than the deadline", (it) => {
      it.effect("is cut off by the deadline", () =>
        Effect.gen(function* () {
          const fiber = yield* Effect.forkChild(failure)
          yield* TestClock.adjust(Duration.seconds(41))
          const error = yield* Fiber.join(fiber)
          expect(error).toMatchObject({ trouble: "down", retryable: true })
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([busy(), hello], {
      model,
      fallbackModels: [fallbackModel],
      policy: ModelPolicy.make({ backoff: Duration.minutes(1) })
    })
    layer(run.layer)("retry backoff longer than the whole-call deadline", (it) => {
      it.effect("expires at the deadline before a second attempt starts", () =>
        Effect.gen(function* () {
          const done = yield* Deferred.make<void>()
          const fiber = yield* failure.pipe(Effect.ensuring(Deferred.succeed(done, undefined)), Effect.forkChild)
          yield* TestClock.adjust(Duration.millis(39_999))
          const completedEarly = yield* Deferred.isDone(done)
          expect(completedEarly).toBe(false)
          expect(run.calls()).toBe(1)
          yield* TestClock.adjust(Duration.millis(1))
          const completedOnTime = yield* Deferred.isDone(done)
          expect(completedOnTime).toBe(true)
          const error = yield* Fiber.join(fiber)
          expect(error).toMatchObject({ trouble: "down", retryable: true })
          expect(run.calls()).toBe(1)
        })
      )
    })
  }
})

const sent = MutableRef.make(0)
const counted = () => {
  MutableRef.increment(sent)
  return new Response("{}", { status: 500 })
}

describe("AI off", () => {
  for (const why of ["noKey", "disabled"] as const) {
    layer(OpenRouterTest.off(why, model))(`scripted off: ${why}`, (it) => {
      it.effect("reports its status and fails with noKey in both call forms", () =>
        Effect.gen(function* () {
          const openRouter = yield* OpenRouter
          const direct = yield* Effect.flip(openRouter.generateObject(prompt, Greeting))
          const piped = yield* Effect.flip(pipe(prompt, openRouter.generateObject(Greeting)))
          expect(openRouter.status).toMatchObject({ kind: "off", why, model })
          expect(direct).toBeInstanceOf(ModelUnavailable)
          expect(piped).toBeInstanceOf(ModelUnavailable)
          expect(direct).toMatchObject({ trouble: "noKey", retryable: false })
          expect(piped).toMatchObject({ trouble: "noKey", retryable: false })
        })
      )
    })
  }
  layer(OpenRouterTest.overHttp(OpenRouterSettings.make({ model }), counted, ModelPolicy.default))(
    "with no key",
    (it) => {
      it.effect("says noKey, and makes no request", () =>
        Effect.gen(function* () {
          const openRouter = yield* OpenRouter
          const error = yield* failure
          expect(openRouter.status).toMatchObject({ kind: "off", why: "noKey" })
          expect(error.trouble).toBe("noKey")
          expect(MutableRef.get(sent)).toBe(0)
        })
      )
    }
  )
  layer(
    OpenRouterTest.overHttp(
      OpenRouterSettings.make({ model, enabled: false, apiKey: O.some(Redacted.make("test-key")) }),
      counted,
      ModelPolicy.default
    )
  )("turned off with a key", (it) => {
    it.effect("says noKey, and makes no request", () =>
      Effect.gen(function* () {
        const openRouter = yield* OpenRouter
        const error = yield* failure
        expect(openRouter.status).toMatchObject({ kind: "off", why: "disabled" })
        expect(error.trouble).toBe("noKey")
        expect(MutableRef.get(sent)).toBe(0)
      })
    )
  })
})

describe("over OpenRouter's real client", () => {
  const syntheticKey = "synthetic-openrouter-key"
  const settings = OpenRouterSettings.make({
    model: ModelId.make("anthropic/claude-haiku-5.5"),
    fallbackModels: [ModelId.make("google/gemini-3.8-flash")],
    apiKey: O.some(Redacted.make(syntheticKey))
  })
  const json = { status: 200, headers: { "content-type": "application/json" } }
  const reportedModel = "google/gemini-3.8-flash-2026"
  const answer = (costFields: { readonly cost?: number | null }) =>
    Response.json(
      {
        id: "gen-test",
        object: "chat.completion",
        created: 1,
        model: reportedModel,
        system_fingerprint: null,
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: hello.text } }],
        usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17, ...costFields }
      },
      json
    )
  const bodies = MutableRef.make<ReadonlyArray<string>>([])

  layer(
    OpenRouterTest.overHttp(
      settings,
      (request) => {
        if (request.body instanceof HttpBody.Uint8Array) {
          const text = new TextDecoder().decode(request.body.body)
          MutableRef.update(bodies, (all) => [...all, text])
        }
        return answer({ cost: 0.000042 })
      },
      ModelPolicy.default
    )
  )("an answer", (it) => {
    it.effect("sends the messages and request options and reports the provider's model and usage", () =>
      Effect.gen(function* () {
        const openRouter = yield* OpenRouter
        const got = yield* openRouter.generateObject(
          ModelPrompt.make({
            name: "greeting",
            system: O.some("Use a friendly tone."),
            prompt: "Say hello.",
            maxOutputTokens: O.some(50)
          }),
          Greeting
        )
        expect(got.value.greeting).toBe("Hello")
        expect(got.answered.usage.inputTokens).toBe(12)
        assertSome(got.answered.usage.costMicroUsd, 42)
        expect(got.answered).toMatchObject({ model: reportedModel, fallback: true })
        const [first] = MutableRef.get(bodies)
        assertDefined(first)
        const body = yield* S.decodeEffect(S.fromJsonString(S.Unknown))(first)
        expect(body).toMatchObject({
          model: "anthropic/claude-haiku-5.5",
          models: ["anthropic/claude-haiku-5.5", "google/gemini-3.8-flash"],
          messages: [
            { role: "system", content: [{ type: "text", text: "Use a friendly tone." }] },
            { role: "user", content: "Say hello." }
          ],
          max_tokens: 50,
          response_format: { type: "json_schema", json_schema: { name: "greeting", strict: true } }
        })
      })
    )
  })

  for (const [name, fields, expected] of [
    ["missing", {}, O.none()],
    ["null", { cost: null }, O.none()],
    ["zero", { cost: 0 }, O.some(0)],
    ["fractional", { cost: 0.0000016 }, O.some(2)],
    ["negative", { cost: -0.001 }, O.none()],
    ["at the exclusive upper boundary", { cost: 1_000_000 }, O.none()]
  ] as const) {
    layer(OpenRouterTest.overHttp(settings, () => answer(fields), fast))(`provider cost: ${name}`, (it) => {
      it.effect("returns a successful answer with the expected cost", () =>
        Effect.gen(function* () {
          const got = yield* greet
          expect(got.value.greeting).toBe("Hello")
          O.match(expected, {
            onNone: () => assertNone(got.answered.usage.costMicroUsd),
            onSome: (cost) => assertSome(got.answered.usage.costMicroUsd, cost)
          })
        })
      )
    })
  }

  const refusedCalls = MutableRef.make(0)
  const warnings = MutableRef.make<ReadonlyArray<ReturnType<typeof Logger.formatStructured.log>>>([])
  const logger = Logger.layer([
    Logger.make((entry) => {
      if (entry.logLevel === "Warn") {
        MutableRef.update(warnings, (all) => [...all, Logger.formatStructured.log(entry)])
      }
    })
  ])
  layer(
    OpenRouterTest.overHttp(
      settings,
      () => {
        MutableRef.increment(refusedCalls)
        const message = `Rejected ${syntheticKey}. Repeated: ${syntheticKey}.`
        return Response.json(
          { error: { code: 401, message } },
          {
            status: 401,
            headers: json.headers
          }
        )
      },
      fast
    ).pipe(Layer.merge(logger))
  )("HTTP 401", (it) => {
    it.effect("refuses once and redacts the echoed key in the structured warning", () =>
      Effect.gen(function* () {
        const error = yield* failure
        expect(error).toMatchObject({ trouble: "refused", retryable: false })
        expect(MutableRef.get(refusedCalls)).toBe(1)
        const entries = MutableRef.get(warnings)
        expect(entries).toHaveLength(1)
        expect(entries[0]).toMatchObject({
          message: "Model call failed",
          annotations: { "ai.detail": expect.stringContaining("AuthenticationError") }
        })
        const serialized = yield* S.encodeEffect(S.fromJsonString(S.Unknown))(entries)
        expect(serialized).toContain("[REDACTED]")
        expect(serialized).not.toContain(syntheticKey)
      })
    )
  })

  for (const [status, trouble, retryable, attempts] of [
    [402, "refused", false, 1],
    [429, "busy", true, 3],
    [400, "down", false, 1]
  ] as const) {
    const requests = MutableRef.make(0)
    layer(
      OpenRouterTest.overHttp(
        settings,
        () => {
          MutableRef.increment(requests)
          return Response.json(
            { error: { code: status, message: "no" } },
            {
              status,
              headers: json.headers
            }
          )
        },
        fast
      )
    )(`HTTP ${status}: ${trouble}`, (it) => {
      it.effect(`is ${trouble} after ${attempts} request(s)`, () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(error).toMatchObject({ trouble, retryable })
          expect(MutableRef.get(requests)).toBe(attempts)
        })
      )
    })
  }

  const quotaRequests = MutableRef.make(0)
  // The generated 429 codec drops error.type. Use the client's HTTP status-error path to preserve the raw body.
  const quotaTransport = HttpClient.make((request) =>
    Effect.sync(() => {
      MutableRef.increment(quotaRequests)
      const response = Response.json(
        { error: { code: 429, type: "insufficient_quota", message: "Quota exhausted" } },
        { status: 429, headers: json.headers }
      )
      return HttpClientResponse.fromWeb(request, response)
    })
  ).pipe(HttpClient.filterStatusOk)
  layer(OpenRouter.layer(settings, fast).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, quotaTransport))))(
    "HTTP 429 with insufficient_quota",
    (it) => {
      it.effect("refuses without retrying quota exhaustion", () =>
        Effect.gen(function* () {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "refused", retryable: false })
          expect(MutableRef.get(quotaRequests)).toBe(1)
        })
      )
    }
  )

  const started = Deferred.makeUnsafe<void>()
  const interrupted = Deferred.makeUnsafe<void>()
  const requests = MutableRef.make(0)
  const hungTransport = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() =>
      Effect.sync(() => MutableRef.increment(requests)).pipe(
        Effect.andThen(Deferred.succeed(started, undefined)),
        Effect.andThen(Effect.never),
        Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined))
      )
    )
  )
  layer(OpenRouter.layer(settings, fast).pipe(Layer.provide(hungTransport)))("an in-flight HTTP request", (it) => {
    it.effect("is interrupted when the caller is cancelled", () =>
      Effect.gen(function* () {
        const fiber = yield* Effect.forkChild(greet)
        yield* Deferred.await(started)
        yield* Fiber.interrupt(fiber)
        const transportCancelled = yield* Deferred.isDone(interrupted)
        expect(transportCancelled).toBe(true)
        expect(MutableRef.get(requests)).toBe(1)
      })
    )
  })
})

it("ModelPolicy's defaults are today's policy", () => {
  expect(Duration.toMillis(ModelPolicy.default.attemptTimeout)).toBe(15_000)
  expect(ModelPolicy.default.retries).toBe(2)
  expect(Duration.toMillis(ModelPolicy.default.deadline)).toBe(40_000)
})
