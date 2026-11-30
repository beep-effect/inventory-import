/**
 * A routine refusal is one log line with no stack (Benjamin, 2026-11-29): a 403 and a 409 sent to the app over HTTP,
 * each read back from the console the app's logger writes to. The claim that would hurt if wrong: a refusal writes a
 * stack, or two lines, or no line that says who was refused what.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import { TestFetch, inMemoryApp, noNetwork, send, testSettings } from "./support/app.ts"

/**
 * The in-memory app acting as `member`, logging JSON at Info into one test console that the test reads too. The
 * console is the app's own output, so it reaches every request's logger.
 */
const appAs = (member: Member) =>
  Layer.unwrap(
    Effect.map(TestConsole.make, (console) => {
      const captured = Layer.succeed(Console.Console)(console)
      const app = inMemoryApp({
        docs: false,
        http: noNetwork,
        settings: { ...testSettings, LOG_LEVEL: "Info", LOG_FORMAT: "json" },
        member,
        ai: OpenRouterTest.off("noKey", ModelId.make("test/model"))
      }).pipe(Layer.provideMerge(captured))
      return Layer.merge(TestFetch.layer(app), captured)
    })
  )

/** The lines the app wrote that name a refusal, one string each. */
const refusals = Effect.map(TestConsole.logLines, (lines) =>
  A.filter(
    A.map(lines, (line) => (P.isString(line) ? line : Formatter.format(line))),
    Str.includes("Refused")
  )
)

const priya = Member.make({
  id: MemberId.make("mem_priya"),
  name: "Priya Nair",
  role: "viewer",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

layer(appAs(priya))("a viewer's write", (it) => {
  it.effect("is a 403 that writes one Info line naming who was refused what, with no stack", () =>
    Effect.gen(function* () {
      const refused = yield* send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/v1/people",
        body: O.some({ email: "someone@example.com", role: "editor" }),
        headers: {}
      })
      expect(refused.status).toBe(403)
      const lines = yield* refusals
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"INFO"')
      expect(lines[0]).toContain("Refused POST /api/v1/people: Forbidden")
      expect(lines[0]).toContain('"actor.id":"mem_priya"')
      expect(lines[0]).toContain('"error.type":"@beep/inventory/kernel/AccessError/Forbidden"')
      expect(lines[0]).not.toContain("    at ")
      expect(lines[0]).not.toContain("Example Works (test)")
    })
  )
})

layer(appAs(dana))("the last admin made a viewer", (it) => {
  it.effect("is a 409 that writes one Warn line naming who was refused what, with no stack", () =>
    Effect.gen(function* () {
      const refused = yield* send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/v1/people/mem_dana/role",
        body: O.some({ role: "viewer" }),
        headers: {}
      })
      expect(refused.status).toBe(409)
      const lines = yield* refusals
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"WARN"')
      expect(lines[0]).toContain("Refused POST /api/v1/people/mem_dana/role: LastAdmin")
      expect(lines[0]).toContain('"actor.id":"mem_dana"')
      expect(lines[0]).not.toContain("    at ")
    })
  )
})
