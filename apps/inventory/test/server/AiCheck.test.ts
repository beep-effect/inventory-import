/**
 * The AI check reports the time spent waiting for the model.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Latch from "effect/Latch"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as TestClock from "effect/testing/TestClock"

import type { OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import type { AnswerSchema, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { AiCheck, Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { inMemoryHandlers } from "./support/app.ts"
import { marcus as editor } from "./support/members.ts"

const scripted = OpenRouterTest.scripted([{ text: '{"greeting":"Hello from the test model"}', modelId: O.none() }], {
  model: ModelId.make("scripted/model"),
  fallbackModels: [],
  policy: ModelPolicy.default
})

// Opened once the model is asked: the day's allowance is taken first, and the clock may move only once the model's
// wait has begun, or the wait would start after the clock moved and never end.
const asked = Latch.makeUnsafe()

const slowModel = OpenRouter.pipe(
  Effect.map((model) => {
    const generateObject: OpenRouterShape["generateObject"] = dual(
      2,
      <Sc extends AnswerSchema>(prompt: ModelPrompt, schema: Sc) =>
        Latch.open(asked).pipe(Effect.andThen(model.generateObject(prompt, schema).pipe(Effect.delay("1200 millis"))))
    )
    return OpenRouter.of({ ...model, generateObject })
  }),
  Layer.effect(OpenRouter),
  Layer.provide(scripted.layer)
)

layer(inMemoryHandlers({ member: editor, ai: slowModel }))("checking the AI model", (it) => {
  it.effect(
    "reports the 1,200 ms the model took to answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestApiNeeds<"system">> {
      const client = yield* HttpApiTest.groups(Api, ["system"])
      yield* TestClock.setTime(10_000)
      const check = yield* client.system.checkAi().pipe(Effect.forkChild({ startImmediately: true }))
      yield* Latch.await(asked)
      yield* Effect.yieldNow
      yield* TestClock.adjust("1200 millis")
      const answer = yield* Fiber.join(check)
      expect(Duration.toMillis(answer.millis)).toBe(1200)
    })
  )
})

it.effect(
  "encodes whole elapsed milliseconds while keeping precision in the handler's value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const elapsed = Duration.nanos(1_250_001n)
    const written = yield* AiCheck.Millis.encodeEffect(elapsed)
    expect(written).toBe(1)
    expect(Duration.toNanosUnsafe(elapsed)).toBe(1_250_001n)
    const lessThanAMillisecond = yield* AiCheck.Millis.encodeEffect(Duration.nanos(1n))
    expect(lessThanAMillisecond).toBe(0)
    const last = Duration.nanos(BigInt(Number.MAX_SAFE_INTEGER) * 1_000_000n + 999_999n)
    const writtenLast = yield* AiCheck.Millis.encodeEffect(last)
    expect(writtenLast).toBe(Number.MAX_SAFE_INTEGER)
    expect(AiCheck.Millis.encodeOption(Duration.nanos(-1n))).toEqual(O.none())
    expect(AiCheck.Millis.decodeOption(-1)).toEqual(O.none())
    expect(AiCheck.Millis.encodeOption(Duration.infinity)).toEqual(O.none())
  })
)
