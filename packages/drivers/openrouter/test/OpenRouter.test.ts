/**
 * The model path's rules, with no key and no spend: an answer is decoded and says who gave it; a transient failure is
 * tried again within the policy and a bad answer never is; each attempt and the whole call are bounded in time; AI
 * off makes no request; and what OpenRouter is sent, and how its statuses map, through its real client.
 *
 * @packageDocumentation
 */

import * as Generated from "@effect/ai-openrouter/Generated"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual, identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as AiError from "effect/ai/AiError"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import * as Meter from "@beep/observability/Meter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import { modelCalls, modelCost, modelTokens } from "@beep/openrouter/OpenRouterMetrics"
import type { ModelAnswer } from "@beep/openrouter/OpenRouterModel"
import { ModelId, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import type { ScriptedReply } from "@beep/openrouter/OpenRouterTest"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../src/internal/identity.ts"
import { ask } from "../src/internal/plan.ts"

class Greeting extends S.Opaque<Greeting, { readonly brand: unique symbol }>()(
  S.Struct({ greeting: S.String.pipe(S.annotateKey({ description: "The words used to greet the reader" })) }).pipe(
    $I.annotate("Greeting", { description: "A greeting returned by the model" })
  )
) {}

class Quantity extends S.Opaque<Quantity, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.NumberFromString.check(S.isInt()).pipe(
      S.annotateKey({ description: "The count reported as text on the wire" })
    )
  }).pipe($I.annotate("Quantity", { description: "A model's count decoded as an integer" }))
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
const busy = () => attemptError(AiError.RateLimitError.make({}))
const refused = () => attemptError(AiError.AuthenticationError.make({ kind: "InvalidKey" }))

/** A warning as `Logger.consoleStructured` writes it to the console: one object, its annotations as data. */
class LoggedWarning extends S.Opaque<LoggedWarning, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the structured logger level.
    level: S.Literal("WARN").pipe(S.annotateKey({ description: "The level the structured logger names" })),
    message: S.Unknown.pipe(S.annotateKey({ description: "What was logged" })),
    annotations: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The log's annotations, by key" }))
  }).pipe($I.annotate("LoggedWarning", { description: "A warning the structured logger wrote" }))
) {
  static readonly is = S.is(this)
}

/** An Info line as `Logger.consoleStructured` writes it: the one line a model call ends with. */
class LoggedInfo extends S.Opaque<LoggedInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the structured logger level.
    level: S.Literal("INFO").pipe(S.annotateKey({ description: "The level the structured logger names" })),
    message: S.Unknown.pipe(S.annotateKey({ description: "What was logged" })),
    annotations: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The log's annotations, by key" }))
  }).pipe($I.annotate("LoggedInfo", { description: "An Info line the structured logger wrote" }))
) {
  static readonly is = S.is(this)
}

/** `LoggedInfo` as the logger wrote it. */
declare namespace LoggedInfo {
  export interface Encoded {
    readonly level: "INFO"
    readonly message: unknown
    readonly annotations: R.ReadonlyRecord<string, unknown>
  }
}

/** The structured logger in place of the default one, writing to the test's console (`TestConsole`). */
const structuredLogs = Logger.layer([Logger.consoleStructured])

/** The warnings the test's console holds, each the object the structured logger wrote, in order. */
const warnings = Effect.map(TestConsole.logLines, A.filter(LoggedWarning.is))

/** The Info lines the test's console holds, in order. */
const outcomes = Effect.map(TestConsole.logLines, A.filter(LoggedInfo.is))

const greet = OpenRouter.pipe(Effect.flatMap((openRouter) => pipe(prompt, openRouter.generateObject(Greeting))))
const failure = greet.pipe(Effect.flip)

describe("a scripted model", () => {
  {
    const run = OpenRouterTest.scripted([hello], { model, fallbackModels: [], policy: ModelPolicy.default })
    const calls = run.calls
    layer(run.layer)("an answer", (it) => {
      it.effect(
        "is decoded and names the model that gave it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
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
      it.effect(
        "returns the integer decoded from the wire string",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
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
      it.effect(
        "chooses the model and fallback flag from usable metadata",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
          const answer = yield* greet
          expect(answer.answered).toMatchObject({ model: expected, fallback })
        })
      )
    })
  }

  // The model asked is named like its fallback with more after it: answered as itself it is no fallback.
  const longer = ModelId.make("scripted/backup-pro")
  for (const [reported, fallback] of [
    ["scripted/backup-pro", false],
    ["scripted/backup-pro-2026", false],
    ["scripted/backup-2026", true]
  ] as const) {
    const run = OpenRouterTest.scripted([{ ...hi, modelId: O.some(reported) }], {
      model: longer,
      fallbackModels: [fallbackModel],
      policy: fast
    })
    layer(run.layer)(`${reported}, asked for ${longer} with ${fallbackModel} behind it`, (it) => {
      it.effect(
        `is ${fallback ? "" : "not "}a fallback`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
          const answer = yield* greet
          expect(answer.answered).toMatchObject({ model: reported, fallback })
        })
      )
    })
  }

  it.effect(
    "reports the primary when the provider omits model metadata",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable> {
      const languageModel = yield* LanguageModel.make({
        generateText: () => Effect.succeed([{ type: "text", text: hello.text }]),
        streamText: () => Stream.empty
      })
      const answer = yield* ask({
        toolkit: O.none(),
        models: Context.make(LanguageModel.LanguageModel, languageModel),
        model,
        fallbackModels: [fallbackModel],
        policy: fast,
        prompt,
        schema: Greeting,
        withConfig: dual(
          2,
          <A, E, R>(effect: Effect.Effect<A, E, R>, _maxOutputTokens: O.Option<number>): Effect.Effect<A, E, R> =>
            effect
        ),
        providerText: O.some(identity)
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
      it.effect(
        "answers on the second attempt",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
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
      it.effect(
        "gives up after the policy's retries, as busy",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(ModelUnavailable.is(error)).toBe(true)
          expect(error).toMatchObject({ trouble: "Busy", retryable: true })
          expect(calls()).toBe(3)
        })
      )
    })
  }

  for (const [retries, replies, attempts] of [
    [0, [busy(), hello], 1],
    [1, [busy(), busy(), hello], 2]
  ] as const) {
    const run = OpenRouterTest.scripted(replies, {
      model,
      fallbackModels: [],
      policy: ModelPolicy.make({ retries, backoff: Duration.zero })
    })
    layer(run.layer)(`busy with a retry budget of ${retries}`, (it) => {
      it.effect(
        `gives up as busy after ${attempts} attempt(s)`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "Busy", retryable: true })
          expect(run.calls()).toBe(attempts)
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
      it.effect(
        "is asked for once, and never again",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "BadAnswer", retryable: false })
          expect(calls()).toBe(1)
        })
      )
    })
  }

  {
    const unsupported = AiError.UnsupportedSchemaError.make({ description: "Unsupported test schema" })
    const run = OpenRouterTest.scripted([attemptError(unsupported), hello], { model, fallbackModels: [], policy: fast })
    layer(run.layer)("an unsupported caller schema", (it) => {
      it.effect(
        "reports a nonretryable bad answer after one attempt",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "BadAnswer", retryable: false })
          expect(run.calls()).toBe(1)
        })
      )
    })
  }

  {
    const reason = AiError.AuthenticationError.make({ kind: "InvalidKey", http: {} })
    const run = OpenRouterTest.scripted([attemptError(reason)], { model, fallbackModels: [], policy: fast })
    layer(Layer.merge(run.layer, structuredLogs))("an HTTP error without a response or body", (it) => {
      it.effect(
        "logs only the error tag as its detail",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          yield* failure
          const entries = yield* warnings
          expect(entries).toHaveLength(1)
          expect(entries[0]).toMatchObject({
            message: "Model call failed",
            annotations: { "ai.detail": "AuthenticationError" }
          })
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([refused(), hello], { model, fallbackModels: [], policy: fast })
    const calls = run.calls
    layer(run.layer)("a refused key", (it) => {
      it.effect(
        "is not tried again",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "Refused", retryable: false })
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
      it.effect(
        "answers on the second attempt",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
          const answer = yield* greet
          expect(answer.value.greeting).toBe("Hello")
          expect(run.calls()).toBe(2)
        })
      )
    })

    const exhausted = OpenRouterTest.scripted([attemptError(reason)], { model, fallbackModels: [], policy: fast })
    layer(exhausted.layer)(`${name} on every attempt`, (it) => {
      it.effect(
        "gives up after the policy's retries, as down",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "Down", retryable: true })
          expect(exhausted.calls()).toBe(3)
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
      it.effect(
        "stops after one attempt with a nonretryable down failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "Down", retryable: false })
          expect(run.calls()).toBe(1)
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([busy(), busy(), hello], {
      model,
      fallbackModels: [],
      policy: ModelPolicy.make({ backoff: Duration.millis(500) })
    })
    const random = Layer.succeed(Random.Random, {
      nextDoubleUnsafe: () => 0.25,
      nextIntUnsafe: () => 0
    })
    layer(Layer.mergeAll(run.layer, random, structuredLogs))("positive retry backoff", (it) => {
      it.effect(
        "doubles the jittered delay between attempts",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
          const fiber = yield* Effect.forkChild(greet)
          yield* TestClock.adjust(Duration.millis(449))
          expect(run.calls()).toBe(1)
          yield* TestClock.adjust(Duration.millis(1))
          expect(run.calls()).toBe(2)
          yield* TestClock.adjust(Duration.millis(899))
          expect(run.calls()).toBe(2)
          yield* TestClock.adjust(Duration.millis(1))
          expect(run.calls()).toBe(3)
          const answer = yield* Fiber.join(fiber)
          expect(answer.value.greeting).toBe("Hello")
          const entries = yield* warnings
          const failedAttempt = expect.objectContaining({
            message: "Model call failed",
            annotations: expect.objectContaining({ "gen_ai.request.model": model })
          })
          expect(entries).toEqual([failedAttempt, failedAttempt])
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
      it.effect(
        "expires at the deadline before a second attempt starts",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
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
          expect(error).toMatchObject({ trouble: "Down", retryable: true })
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
  for (const [why, trouble] of [
    ["NoKey", "NoKey"],
    ["Disabled", "Off"]
  ] as const) {
    layer(OpenRouterTest.off(why, model))(`scripted off: ${why}`, (it) => {
      it.effect(
        `reports its status and fails with ${trouble} in both call forms`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const openRouter = yield* OpenRouter
          const direct = yield* Effect.flip(openRouter.generateObject(prompt, Greeting))
          const piped = yield* Effect.flip(pipe(prompt, openRouter.generateObject(Greeting)))
          expect(openRouter.status).toMatchObject({ kind: "Off", why, model })
          expect(direct).toBeInstanceOf(ModelUnavailable)
          expect(piped).toBeInstanceOf(ModelUnavailable)
          expect(direct).toMatchObject({ trouble, retryable: false })
          expect(piped).toMatchObject({ trouble, retryable: false })
        })
      )
    })
  }
  layer(OpenRouterTest.overHttp(OpenRouterSettings.make({ model }), counted, ModelPolicy.default))(
    "with no key",
    (it) => {
      it.effect(
        "says noKey, and makes no request",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const openRouter = yield* OpenRouter
          const error = yield* failure
          expect(openRouter.status).toMatchObject({ kind: "Off", why: "NoKey" })
          expect(error.trouble).toBe("NoKey")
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
    it.effect(
      "says off, and makes no request",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
        const openRouter = yield* OpenRouter
        const error = yield* failure
        expect(openRouter.status).toMatchObject({ kind: "Off", why: "Disabled" })
        expect(error.trouble).toBe("Off")
        expect(MutableRef.get(sent)).toBe(0)
      })
    )
  })
  // Turning AI off wins over a missing key: the person is never asked for a key while AI is turned off.
  layer(OpenRouterTest.overHttp(OpenRouterSettings.make({ model, enabled: false }), counted, ModelPolicy.default))(
    "turned off with no key",
    (it) => {
      it.effect(
        "says off, not noKey, and makes no request",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const openRouter = yield* OpenRouter
          const error = yield* failure
          expect(openRouter.status).toMatchObject({ kind: "Off", why: "Disabled" })
          expect(error.trouble).toBe("Off")
          expect(MutableRef.get(sent)).toBe(0)
        })
      )
    }
  )
})

/**
 * What the driver's metrics hold for `asked`, the model a call names: answers by a fallback, answers by the model
 * itself, input tokens, output tokens and cost. A test reads it before and after a call.
 */
const measured = (asked: ModelId) => {
  const model = { "gen_ai.request.model": asked }
  const answers = { ...model, "app.outcome": "Ok" }
  const fallback = { ...model, "app.ai.fallback": "true" }
  return Effect.map(
    Effect.all(
      [
        Meter.read(modelCalls, { ...answers, "app.ai.fallback": "true" }),
        Meter.read(modelCalls, { ...answers, "app.ai.fallback": "false" }),
        Meter.read(modelTokens, { ...fallback, "gen_ai.token.type": "input" }),
        Meter.read(modelTokens, { ...fallback, "gen_ai.token.type": "output" }),
        Meter.read(modelCost, fallback)
      ],
      { concurrency: 1 }
    ),
    A.map((state) => state.count)
  )
}

describe("over OpenRouter's real client", () => {
  const syntheticKey = "synthetic-openrouter-key"
  const settings = OpenRouterSettings.make({
    model: ModelId.make("anthropic/claude-haiku-5.5"),
    fallbackModels: [ModelId.make("openai/gpt-5.5"), ModelId.make("google/gemini-3.8-flash")],
    apiKey: O.some(Redacted.make(syntheticKey))
  })
  const json = { status: 200, headers: R.singleton("content-type", "application/json") }
  const reportedModel = "google/gemini-3.8-flash-2026"
  const encodeCompletion = S.encodeEffect(S.fromJsonString(Generated.SendChatCompletionRequest200))
  const completion: {
    (
      choices: Generated.SendChatCompletionRequest200["choices"]
    ): (costFields: Pick<Generated.ChatUsage, "cost">) => Response
    (
      costFields: Pick<Generated.ChatUsage, "cost">,
      choices: Generated.SendChatCompletionRequest200["choices"]
    ): Response
  } = dual(
    2,
    (
      costFields: Pick<Generated.ChatUsage, "cost">,
      choices: Generated.SendChatCompletionRequest200["choices"]
    ): Response =>
      new Response(
        Effect.runSync(
          encodeCompletion(
            Generated.SendChatCompletionRequest200.make({
              id: "gen-test",
              object: "chat.completion",
              created: 1,
              model: reportedModel,
              system_fingerprint: null,
              choices,
              usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17, ...costFields }
            })
          )
        ),
        json
      )
  )
  const answer = (costFields: Pick<Generated.ChatUsage, "cost">) =>
    completion(costFields, [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: hello.text } }])
  const requests = MutableRef.make<ReadonlyArray<{ readonly headers: Headers.Headers; readonly body: string }>>([])

  layer(
    OpenRouterTest.overHttp(
      settings,
      (request) => {
        if (request.body instanceof HttpBody.Uint8Array) {
          const text = new TextDecoder().decode(request.body.body)
          MutableRef.update(requests, (all) => [...all, { headers: request.headers, body: text }])
        }
        return answer({ cost: 0.000042 })
      },
      ModelPolicy.default
    )
  )("an answer", (it) => {
    it.effect(
      "sends the messages and request options and reports the provider's model and usage",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModelUnavailable, OpenRouter> {
        const openRouter = yield* OpenRouter
        const before = yield* measured(settings.model)
        const got = yield* openRouter.generateObject(
          ModelPrompt.make({
            name: "greeting",
            system: O.some("Use a friendly tone."),
            prompt: "Say hello.",
            maxOutputTokens: O.some(50)
          }),
          Greeting
        )
        // The metrics hold the same answer: one call, by a fallback, with its tokens and its cost, by the model asked.
        const after = yield* measured(settings.model)
        expect(A.zipWith(after, before, (now, then) => now - then)).toEqual([1, 0, 12, 5, 42])
        expect(openRouter.status).toEqual({
          kind: "On",
          model: "anthropic/claude-haiku-5.5",
          fallbackModels: ["openai/gpt-5.5", "google/gemini-3.8-flash"]
        })
        expect(got.value.greeting).toBe("Hello")
        expect(got.answered.usage.inputTokens).toBe(12)
        expect(got.answered.usage.outputTokens).toBe(5)
        assertSome(got.answered.usage.costMicroUsd, 42)
        expect(got.answered).toMatchObject({ model: reportedModel, fallback: true })
        const [first] = MutableRef.get(requests)
        assertDefined(first)
        assertSome(Headers.get(first.headers, "authorization"), `Bearer ${syntheticKey}`)
        const body = yield* UnknownValue.FromJson.decodeEffect(first.body)
        expect(body).toMatchObject({
          model: "anthropic/claude-haiku-5.5",
          models: ["anthropic/claude-haiku-5.5", "openai/gpt-5.5", "google/gemini-3.8-flash"],
          messages: [
            { role: "system", content: [{ type: "text", text: "Use a friendly tone." }] },
            { role: "user", content: "Say hello." }
          ],
          max_tokens: 50,
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "greeting",
              strict: true,
              schema: { required: ["greeting"], properties: { greeting: { type: "string" } } }
            }
          }
        })
      })
    )
  })

  {
    const requestBody = MutableRef.make("")
    layer(
      OpenRouterTest.overHttp(
        settings,
        (request) => {
          if (request.body instanceof HttpBody.Uint8Array) {
            MutableRef.set(requestBody, new TextDecoder().decode(request.body.body))
          }
          return answer({})
        },
        fast
      )
    )("a prompt without optional settings", (it) => {
      it.effect(
        "sends only the user message and leaves the output uncapped",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModelUnavailable, OpenRouter> {
          yield* greet
          const request = MutableRef.get(requestBody)
          const body = yield* UnknownValue.FromJson.decodeEffect(request)
          expect(body).toHaveProperty("messages", [{ role: "user", content: "Say hello." }])
          expect(body).not.toHaveProperty("max_tokens")
        })
      )
    })
  }

  for (const [name, fields, expected] of [
    ["missing", {}, O.none()],
    ["null", { cost: null }, O.none()],
    ["zero", { cost: 0 }, O.some(0)],
    ["fractional", { cost: 0.0000016 }, O.some(2)],
    ["negative", { cost: -0.001 }, O.none()],
    ["just below the upper boundary", { cost: 999_999.9999999999 }, O.some(1_000_000_000_000)],
    ["at the exclusive upper boundary", { cost: 1_000_000 }, O.none()]
  ] as const) {
    layer(OpenRouterTest.overHttp(settings, () => answer(fields), fast))(`provider cost: ${name}`, (it) => {
      it.effect(
        "returns a successful answer with the expected cost",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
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

  const longMessagePrefix = Str.repeat(265)("x")
  for (const [name, key, message, forbiddenText, detail] of [
    [
      "a direct message",
      syntheticKey,
      `Rejected ${syntheticKey}. Repeated: ${syntheticKey}.`,
      syntheticKey,
      "AuthenticationError: Rejected [REDACTED]. Repeated: [REDACTED]."
    ],
    ["metadata with a quote", 'synthetic-"quoted-key', "", 'synthetic-\\"quoted-key', "AuthenticationError: HTTP 401"],
    [
      "metadata with a long key",
      `synthetic-long-key-${Str.repeat(500)("x")}`,
      "",
      "synthetic-long-key-",
      "AuthenticationError: HTTP 401"
    ],
    [
      "a reflected key crossing the warning cutoff",
      syntheticKey,
      `${longMessagePrefix}${syntheticKey}${Str.repeat(40)("y")}`,
      "synthetic-",
      `AuthenticationError: ${longMessagePrefix}[REDACTED]yyyy`
    ]
  ] as const) {
    const refusedCalls = MutableRef.make(0)
    layer(
      OpenRouterTest.overHttp(
        // As in development: the provider's text is logged, with the key cut out of it.
        OpenRouterSettings.make(Struct.assign(settings, { providerText: true, apiKey: O.some(Redacted.make(key)) })),
        () => {
          MutableRef.increment(refusedCalls)
          return Response.json(
            { error: { code: 401, message, metadata: { key } } },
            {
              status: 401,
              headers: json.headers
            }
          )
        },
        fast
      ).pipe(Layer.merge(structuredLogs))
    )(`HTTP 401 with ${name}`, (it) => {
      it.effect(
        "refuses once and keeps the echoed key out of the structured warning",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "Refused", retryable: false })
          expect(MutableRef.get(refusedCalls)).toBe(1)
          const entries = yield* warnings
          expect(entries).toHaveLength(1)
          const [entry] = entries
          assertDefined(entry)
          expect(entry.annotations["ai.detail"]).not.toContain(forbiddenText)
          const serialized = yield* UnknownValue.FromJson.encodeEffect(entries)
          expect(serialized).not.toContain(forbiddenText)
          expect(entry).toMatchObject({
            message: "Model call failed",
            annotations: { "ai.detail": detail }
          })
        })
      )
    })
  }

  for (const [name, respond] of [
    ["a malformed HTTP 200 completion", () => Response.json({ choices: [] }, json)],
    ["an HTTP 200 completion without choices", () => completion({}, [])],
    // A time no date can hold: the provider's reply is read as a date, and this one is not one.
    [
      "an HTTP 200 completion whose created time is out of range",
      () =>
        Response.json(
          {
            id: "gen-test",
            object: "chat.completion",
            created: 10_000_000_000_000,
            model: "scripted/primary",
            system_fingerprint: null,
            choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: hello.text } }],
            usage: { prompt_tokens: 12, completion_tokens: 5, total_tokens: 17 }
          },
          json
        )
    ]
  ] as const) {
    const malformedRequests = MutableRef.make(0)
    layer(
      OpenRouterTest.overHttp(
        settings,
        () => {
          MutableRef.increment(malformedRequests)
          return respond()
        },
        fast
      )
    )(name, (it) => {
      it.effect(
        "reports a nonretryable bad answer after one request",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble: "BadAnswer", retryable: false })
          expect(MutableRef.get(malformedRequests)).toBe(1)
        })
      )
    })
  }

  for (const [status, trouble, retryable, attempts] of [
    [402, "Refused", false, 1],
    [429, "Busy", true, 3],
    [400, "Down", false, 1],
    [408, "Down", false, 1]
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
      it.effect(
        `is ${trouble} after ${attempts} request(s)`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const error = yield* failure
          expect(error).toMatchObject({ trouble, retryable })
          expect(MutableRef.get(requests)).toBe(attempts)
        })
      )
    })
  }

  const quotaRequests = MutableRef.make(0)
  // The production transport: no status filter of the test's own, so the 429 reaches the client as OpenRouter sends it.
  const quotaHttp = OpenRouterTest.overHttp(
    settings,
    () => {
      MutableRef.increment(quotaRequests)
      return Response.json(
        { error: { code: 429, type: "insufficient_quota", message: "Quota exhausted" } },
        { status: 429, headers: json.headers }
      )
    },
    fast
  )
  layer(quotaHttp)("HTTP 429 with insufficient_quota", (it) => {
    it.effect(
      "refuses without retrying quota exhaustion",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
        const error = yield* failure
        expect(error).toMatchObject({ trouble: "Refused", retryable: false })
        expect(MutableRef.get(quotaRequests)).toBe(1)
      })
    )
  })

  const hungHttp = (policy: ModelPolicy) => {
    const started = Deferred.makeUnsafe<void>()
    const interrupted = Deferred.makeUnsafe<void>()
    const calls = MutableRef.make(0)
    const transport = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make(() =>
        Effect.sync(() => MutableRef.increment(calls)).pipe(
          Effect.andThen(Deferred.succeed(started, undefined)),
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined))
        )
      )
    )
    return { started, interrupted, calls, layer: OpenRouter.layer(settings, policy).pipe(Layer.provide(transport)) }
  }

  const cancelled = hungHttp(fast)
  layer(cancelled.layer)("an in-flight HTTP request", (it) => {
    it.effect(
      "is interrupted when the caller is cancelled",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, OpenRouter> {
        const fiber = yield* Effect.forkChild(greet)
        yield* Deferred.await(cancelled.started)
        yield* Fiber.interrupt(fiber)
        const transportCancelled = yield* Deferred.isDone(cancelled.interrupted)
        expect(transportCancelled).toBe(true)
        expect(MutableRef.get(cancelled.calls)).toBe(1)
      })
    )
  })

  for (const [name, attemptTimeout, deadline] of [
    ["attempt timeout", Duration.seconds(1), Duration.seconds(2)],
    ["whole-call deadline", Duration.seconds(2), Duration.seconds(1)]
  ] as const) {
    const hung = hungHttp(ModelPolicy.make({ attemptTimeout, deadline, backoff: Duration.zero }))
    layer(hung.layer)(name, (it) => {
      it.effect(
        "interrupts the in-flight transport and reports a retryable down failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelAnswer<Greeting>, OpenRouter> {
          const done = yield* Deferred.make<void>()
          const fiber = yield* failure.pipe(Effect.ensuring(Deferred.succeed(done, undefined)), Effect.forkChild)
          yield* Deferred.await(hung.started)
          yield* TestClock.adjust(Duration.millis(999))
          const completedEarly = yield* Deferred.isDone(done)
          const interruptedEarly = yield* Deferred.isDone(hung.interrupted)
          expect(completedEarly).toBe(false)
          expect(interruptedEarly).toBe(false)
          yield* TestClock.adjust(Duration.millis(1))
          const completedOnTime = yield* Deferred.isDone(done)
          expect(completedOnTime).toBe(true)
          const error = yield* Fiber.join(fiber)
          expect(error).toMatchObject({ trouble: "Down", retryable: true })
          expect(MutableRef.get(hung.calls)).toBe(1)
          const transportCancelled = yield* Deferred.isDone(hung.interrupted)
          expect(transportCancelled).toBe(true)
        })
      )
    })
  }
})

it.effect(
  "ModelPolicy's defaults are today's policy",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* ModelPolicy.decodeEffect({})
    expect(decoded).toEqual(ModelPolicy.make({}))
    expect(Duration.toMillis(ModelPolicy.default.attemptTimeout)).toBe(15_000)
    expect(ModelPolicy.default.retries).toBe(2)
    expect(Duration.toMillis(ModelPolicy.default.backoff)).toBe(500)
    expect(Duration.toMillis(ModelPolicy.default.deadline)).toBe(40_000)
  })
)

it.effect(
  "settings enable the model and leave fallbacks empty by default",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* OpenRouterSettings.decodeEffect({ model })
    expect(decoded).toEqual(OpenRouterSettings.make({ model }))
    expect(decoded).toMatchObject({ enabled: true, fallbackModels: [] })
  })
)

describe("the one line a model call ends with", () => {
  {
    const run = OpenRouterTest.scripted([busy(), hello], { model, fallbackModels: [], policy: fast })
    layer(Layer.merge(run.layer, structuredLogs))("an answer after one failed attempt", (it) => {
      it.effect(
        "is one Info line with the model, the tokens and whether it was a fallback",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ModelUnavailable, OpenRouter> {
          yield* greet
          const lines = yield* outcomes
          expect(lines).toHaveLength(1)
          expect(lines[0]).toMatchObject({
            message: "Model answered",
            annotations: {
              "gen_ai.request.model": model,
              "gen_ai.response.model": model,
              "app.ai.fallback": false,
              "gen_ai.usage.input_tokens": expect.any(Number),
              "gen_ai.usage.output_tokens": expect.any(Number)
            }
          })
          // The failed attempt is its own warning, named by its error's tag.
          const failed = yield* warnings
          expect(failed).toMatchObject([
            { message: "Model call failed", annotations: { "error.type": "RateLimitError" } }
          ])
        })
      )
    })
  }

  {
    const run = OpenRouterTest.scripted([refused()], { model, fallbackModels: [], policy: fast })
    layer(Layer.merge(run.layer, structuredLogs))("a call that ended in trouble", (it) => {
      it.effect(
        "is one Info line with the model and the trouble",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OpenRouter> {
          const refusedCalls = Meter.read(modelCalls, {
            "gen_ai.request.model": model,
            "app.outcome": "Refused",
            "error.type": "Refused"
          })
          const before = yield* refusedCalls
          yield* failure
          const after = yield* refusedCalls
          expect(after.count - before.count).toBe(1)
          const lines = yield* outcomes
          expect(lines).toMatchObject([
            {
              message: "Model did not answer",
              annotations: { "gen_ai.request.model": model, "error.type": "Refused" }
            }
          ])
        })
      )
    })
  }

  {
    const secret = "a cell of the person's file"
    layer(
      OpenRouterTest.overHttp(
        // As deployed: `providerText` is false unless a development build says otherwise.
        OpenRouterSettings.make({
          model: ModelId.make("anthropic/claude-haiku-5.5"),
          apiKey: O.some(Redacted.make("synthetic-openrouter-key"))
        }),
        () =>
          Response.json(
            { error: { code: 401, message: `could not read "${secret}"` } },
            { status: 401, headers: R.singleton("content-type", "application/json") }
          ),
        fast
      ).pipe(Layer.merge(structuredLogs))
    )("a deployed stage", (it) => {
      it.effect(
        "logs the failed attempt by its tag, and never the provider's text",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, OpenRouter> {
          yield* failure
          const entries = yield* warnings
          expect(entries).toMatchObject([
            { message: "Model call failed", annotations: { "error.type": "AuthenticationError" } }
          ])
          expect(A.map(entries, (entry) => R.has(entry.annotations, "ai.detail"))).toEqual([false])
          const everything = yield* TestConsole.logLines
          const written = yield* UnknownValue.FromJson.encodeEffect(everything)
          expect(written).not.toContain(secret)
        })
      )
    })
  }
})
