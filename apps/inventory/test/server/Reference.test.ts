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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { referenceHeader } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"

import { TestFetch, inMemoryApp, noNetwork, send, testOrigin, testSettings } from "./support/app.ts"
import { dana, priya } from "./support/members.ts"
import { dyingModel } from "./support/model.ts"
import { viewRequest } from "./support/view.ts"

/** A model whose every call dies: a bug inside a handler, as the handler meets it. */
const DyingModel = dyingModel(Invariant.make({ message: "the model client broke" }))

/** The in-memory app acting as `member`, its model dying, logging JSON into one test console the test reads too. */
const appAs = (member: Member) =>
  TestConsole.make.pipe(
    Effect.map((console) => {
      const captured = Layer.succeed(Console.Console)(console)
      const app = inMemoryApp({
        docs: false,
        http: noNetwork,
        settings: { ...testSettings, LOG_LEVEL: "Info", LOG_FORMAT: "json" },
        member,
        ai: DyingModel
      }).pipe(Layer.provideMerge(captured))
      return Layer.merge(TestFetch.layer(app), captured)
    }),
    Layer.unwrap
  )

/** The lines the app wrote for a defect, one string each. */
const defects = Effect.map(TestConsole.logLines, (lines) =>
  A.filter(
    A.map(lines, (line) => (P.isString(line) ? line : Formatter.format(line))),
    Str.includes('"error.kind":"defect"')
  )
)

layer(appAs(dana))("a handler that dies", (it) => {
  it.effect(
    "answers 500 with its trace id in the reference header, and the defect's line carries the same id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const answer = yield* send({
        method: "POST",
        path: "/api/v1/assistant/view",
        actingAs: O.some("mem_dana"),
        body: O.some(viewRequest("sort by name")),
        headers: R.singleton("origin", testOrigin)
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
