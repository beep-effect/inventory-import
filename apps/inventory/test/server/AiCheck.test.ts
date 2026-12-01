/**
 * The AI check reports the time spent waiting for the model.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as TestClock from "effect/testing/TestClock"

import type { AnswerSchema, OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import type { ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { Api } from "../../src/api/v1/Api.contract.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { inMemoryHandlers } from "./support/app.ts"

const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

const scripted = OpenRouterTest.scripted([{ text: '{"greeting":"Hello from the test model"}', modelId: O.none() }], {
  model: ModelId.make("scripted/model"),
  fallbackModels: [],
  policy: ModelPolicy.default
})

const slowModel = Layer.effect(
  OpenRouter,
  Effect.map(OpenRouter, (model) => {
    const generateObject: OpenRouterShape["generateObject"] = dual(
      2,
      <Sc extends AnswerSchema>(prompt: ModelPrompt, schema: Sc) =>
        model.generateObject(prompt, schema).pipe(Effect.delay("1200 millis"))
    )
    return OpenRouter.of({ ...model, generateObject })
  })
).pipe(Layer.provide(scripted.layer))

layer(inMemoryHandlers({ member: editor, ai: slowModel }))("checking the AI model", (it) => {
  it.effect(
    "reports the 1,200 ms the model took to answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestApiNeeds<"system">> {
      const client = yield* HttpApiTest.groups(Api, ["system"])
      yield* TestClock.setTime(10_000)
      const check = yield* client.system.checkAi().pipe(Effect.forkChild({ startImmediately: true }))
      yield* TestClock.adjust("1200 millis")
      const answer = yield* Fiber.join(check)
      expect(Duration.toMillis(answer.millis)).toBe(1200)
    })
  )
})
