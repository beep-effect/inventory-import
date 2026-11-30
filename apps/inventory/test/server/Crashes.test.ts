import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { AnswerSchema, ModelAnswer, OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import type { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import type { ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { TestFetch, inMemoryApp, noNetwork, send, testOrigin, testSettings } from "./support/app.ts"

// A crash leaves a record, and never reaches the response (decision "stack inside, none to the browser"). The claims
// that would hurt most if wrong: a request to an app whose layer did not build is answered by the platform's own page,
// without the security headers and with nothing in the log; and a defect's stack, a file path or its text reaches a
// response body, where anyone with a network tab reads it.

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** What the defect says, path and all: none of it may reach a response. */
const defectText = "The model client broke at /srv/app/src/secret.ts"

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
        Effect.die(new DOMException(defectText, "InvalidStateError"))
    )
    const status: OpenRouterShape["status"] = off.status
    return OpenRouter.of({ status, generateObject })
  })
).pipe(Layer.provide(OpenRouterTest.off("noKey", ModelId.make("test/model"))))

/** One log call as it was made: its level, its message's words, and its cause, pretty. */
interface Written {
  readonly level: string
  readonly words: string
  readonly cause: string
}

/** Every log call the second app below is given, as it was made. */
const written: Array<Written> = []
const keepingLog = Logger.layer([
  Logger.make(({ cause, logLevel, message }) => {
    const words = A.map(A.isArray(message) ? message : [message], (part) =>
      P.isString(part) ? part : Formatter.format(part)
    )
    written.push({ level: logLevel, words: A.join(words, " "), cause: Cause.pretty(cause) })
  })
])

/** A stack frame, a file path, or the defect's own words: what a response body must never hold. */
const leaks = (body: string): boolean =>
  /\n\s+at /.test(body) ||
  Str.includes("secret.ts")(body) ||
  Str.includes("/srv/")(body) ||
  Str.includes(defectText)(body)

layer(
  TestFetch.layer(inMemoryApp({ docs: false, http: noNetwork, settings: testSettings, member: dana, ai: DyingModel }))
)("a handler that dies", (it) => {
  it.effect(
    "answers 500 with the security headers, and the body holds no stack, path or defect text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const answer = yield* send({
        method: "POST",
        path: "/api/v1/system/ai-check",
        actingAs: O.some("mem_dana"),
        body: O.some({}),
        headers: { origin: testOrigin }
      })
      expect(answer.status).toBe(500)
      expect(answer.headers.get("x-content-type-options")).toBe("nosniff")
      expect(leaks(answer.text)).toBe(false)
    })
  )
})

layer(
  Layer.merge(
    TestFetch.layer(
      inMemoryApp({
        docs: false,
        http: noNetwork,
        // A setting that does not decode stops the app's layer from building: every request meets it.
        settings: { ...testSettings, LOG_LEVEL: "info" },
        member: dana,
        ai: OpenRouterTest.off("noKey", ModelId.make("test/model"))
      })
    ),
    keepingLog
  )
)("an app whose layer did not build", (it) => {
  it.effect(
    "answers 500 with the security headers and no body, and writes the whole cause as one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const answer = yield* send({
        method: "GET",
        path: "/api/v1/system/status",
        actingAs: O.some("mem_dana"),
        body: O.none(),
        headers: {}
      })
      const calls = A.copy(written)
      expect(answer.status).toBe(500)
      expect(answer.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'")
      expect(answer.headers.get("cache-control")).toBe("no-store")
      expect(answer.text).toBe("")
      // Exactly one line, at Error, and it names the setting and where the build failed: the cause, pretty, with its stack.
      expect(A.map(calls, (call) => [call.level, call.words])).toEqual([["Error", "The app could not answer"]])
      const cause = A.join(
        A.map(calls, (call) => call.cause),
        ""
      )
      expect(cause).toContain("LOG_LEVEL")
      expect(cause).toMatch(/\n\s+at /)
    })
  )
})
