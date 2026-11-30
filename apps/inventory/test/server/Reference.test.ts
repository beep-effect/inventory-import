/**
 * A failure on our side has a reference, the request's trace id (decisions "defect words with reference" and "the
 * reference is the trace id"): a handler that dies answers 500 with it in a header, and the defect's log line carries
 * the same id. The claim that would hurt if wrong: the person quotes a reference that finds no line, or a refusal
 * carries one and reads as a bug.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import type { AnswerSchema, ModelAnswer, OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import type { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import type { ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId, referenceHeader } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"

import { TestFetch, inMemoryApp, noNetwork, send, testOrigin, testSettings } from "./support/app.ts"

/** A model whose every call dies: a bug inside a handler, as the handler meets it. */
const DyingModel = Layer.effect(
  OpenRouter,
  Effect.gen(function* () {
    const off = yield* OpenRouter
    const generateObject: OpenRouterShape["generateObject"] = dual(
      2,
      <Sc extends AnswerSchema>(
        _self: ModelPrompt,
        _schema: Sc
      ): Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable> =>
        Effect.die(Invariant.make({ message: "the model client broke" }))
    )
    const status: OpenRouterShape["status"] = off.status
    return OpenRouter.of({ status, generateObject })
  })
).pipe(Layer.provide(OpenRouterTest.off("noKey", ModelId.make("test/model"))))

/** The in-memory app acting as `member`, its model dying, logging JSON into one test console the test reads too. */
const appAs = (member: Member) =>
  Layer.unwrap(
    Effect.map(TestConsole.make, (console) => {
      const captured = Layer.succeed(Console.Console)(console)
      const app = inMemoryApp({
        docs: false,
        http: noNetwork,
        settings: { ...testSettings, LOG_LEVEL: "Info", LOG_FORMAT: "json" },
        member,
        ai: DyingModel
      }).pipe(Layer.provideMerge(captured))
      return Layer.merge(TestFetch.layer(app), captured)
    })
  )

/** The lines the app wrote for a defect, one string each. */
const defects = Effect.map(TestConsole.logLines, (lines) =>
  A.filter(
    A.map(lines, (line) => (P.isString(line) ? line : Formatter.format(line))),
    Str.includes('"error.kind":"defect"')
  )
)

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

const priya = Member.make({
  id: MemberId.make("mem_priya"),
  name: "Priya Nair",
  role: "viewer",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

layer(appAs(dana))("a handler that dies", (it) => {
  it.effect(
    "answers 500 with its trace id in the reference header, and the defect's line carries the same id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const answer = yield* send({
        method: "POST",
        path: "/api/v1/system/ai-check",
        actingAs: O.some("mem_dana"),
        body: O.some({}),
        headers: { origin: testOrigin }
      })
      expect(answer.status).toBe(500)
      expect(answer.text).toBe("")
      const reference = O.fromNullishOr(answer.headers.get(referenceHeader))
      assertTrue(O.isSome(reference))
      expect(reference.value).toMatch(/^[0-9a-f]{32}$/)
      const lines = yield* defects
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain(`"reference":"${reference.value}"`)
    })
  )
})

layer(appAs(priya))("a refusal", (it) => {
  it.effect(
    "carries no reference: a 403 is the app working",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const refused = yield* send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/v1/people",
        body: O.some({ email: "someone@example.com", role: "editor" }),
        headers: {}
      })
      expect(refused.status).toBe(403)
      expect(refused.headers.get(referenceHeader)).toBeNull()
    })
  )
})
