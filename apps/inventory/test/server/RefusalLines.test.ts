/**
 * A routine refusal is one log line with no stack: a 403 and a 409 sent to the app over HTTP,
 * each read back from the console the app's logger writes to. The claim that would hurt if wrong: a refusal writes a
 * stack, or two lines, or no line that says who was refused what.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import * as Meter from "@beep/observability/Meter"
import { refusals as refusalsCounted } from "@beep/observability/Refusals"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { Member } from "@inventory/kernel/Member"

import {
  TestFetch,
  inMemoryApp,
  logMark,
  loggedSince,
  noNetwork,
  send,
  testOrigin,
  testSettings
} from "./support/app.ts"
import { dana, priya } from "./support/members.ts"

/**
 * The in-memory app acting as `member`, logging JSON at Info. `TestFetch` hands the app the test's console, so the
 * lines every request's logger writes are read back from `TestConsole`.
 */
const appAs = (member: Member) =>
  TestFetch.layer(
    inMemoryApp({
      docs: false,
      http: noNetwork,
      settings: { ...testSettings, LOG_LEVEL: "Info", LOG_FORMAT: "json" },
      member,
      ai: OpenRouterTest.off("NoKey", ModelId.make("test/model"))
    })
  )

/** The lines the app wrote that name a refusal, one string each. */
const refusals = Effect.map(TestConsole.logLines, (lines) =>
  A.filter(
    A.map(lines, (line) => (P.isString(line) ? line : Formatter.format(line))),
    Str.includes("Refused")
  )
)

layer(appAs(priya))("a viewer's write", (it) => {
  it.effect(
    "is a 403 that writes one Info line naming who was refused what, with no stack and nothing secret",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      // Built here, so the file holds no key-shaped string for the key scan (bun run beep laws keys) to refuse.
      const session = `${"session-"}0123456789abcdef`
      const token = `${"token-"}fedcba9876543210`
      const mark = yield* logMark
      const counted = Meter.read(refusalsCounted, { "error.type": "Forbidden" })
      const before = yield* counted
      const refused = yield* send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/v1/people",
        body: O.some({ email: "someone@example.com", role: "editor" }),
        headers: { cookie: `better-auth.session_token=${session}`, authorization: `Bearer ${token}` }
      })
      expect(refused.status).toBe(403)
      const lines = yield* refusals
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"INFO"')
      expect(lines[0]).toContain("Refused POST /api/v1/people: Forbidden")
      expect(lines[0]).toContain('"actor.id":"mem_priya"')
      expect(lines[0]).toContain('"error.type":"@inventory/kernel/Forbidden"')
      expect(lines[0]).not.toContain("    at ")
      // The refusal is counted once, by its short name.
      const after = yield* counted
      expect(after.count - before.count).toBe(1)
      // Nothing secret the request carried, and none of its content beyond ids, in
      // any line the request wrote: the refusal, and the HTTP layer's own line for the response sent.
      const logged = yield* loggedSince(mark)
      expect(logged).toContain("Sent HTTP response")
      for (const secret of [session, token, "someone@example.com", "Example Works (test)", "Priya Nair"]) {
        expect(logged).not.toContain(secret)
      }
    })
  )
})

layer(appAs(dana))("a defined role made twice", (it) => {
  it.effect(
    "is a 409 that writes one Warn line naming who was refused what, with no stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const define = send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/v1/people/roles",
        body: O.some({
          name: "floor-lead",
          base: "admin",
          permissions: {
            organization: ["update"],
            member: ["create"],
            invitation: ["create"],
            team: ["create"],
            ac: ["read"]
          }
        }),
        headers: {}
      })
      const defined = yield* define
      expect(defined.status).toBe(200)
      const refused = yield* define
      expect(refused.status).toBe(409)
      const lines = yield* refusals
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"WARN"')
      expect(lines[0]).toContain("Refused POST /api/v1/people/roles: DefinedRoleRefused")
      expect(lines[0]).toContain('"actor.id":"mem_dana"')
      expect(lines[0]).not.toContain("    at ")
    })
  )
})

layer(appAs(dana))("a model request's response log", (it) => {
  it.effect(
    "keeps the legacy member and the query values out when the origin guard refuses an upgrade",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const fetch = yield* TestFetch
      const mark = yield* logMark
      const member = "mem_private_legacy"
      const read = "private-live-read"
      const url = `${testOrigin}/api/model/usage/member/${member}?read=${read}`
      const answer = yield* fetch.handle(
        new Request(url, { headers: { upgrade: "websocket", "sec-fetch-site": "cross-site" } })
      )
      expect(answer.status).toBe(403)
      const logged = yield* loggedSince(mark)
      expect(logged).toContain("Refused a write from another site")
      expect(logged).toContain('"http.url":"/api/model/usage/member/REDACTED"')
      expect(logged).not.toContain(member)
      expect(logged).not.toContain(read)
    })
  )
  it.effect(
    "keeps the unmatched suffix out of the early refusal and response log",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const fetch = yield* TestFetch
      const mark = yield* logMark
      const path = "/api/model/catalog/member/private-legacy/extra"
      const answer = yield* fetch.handle(new Request(`${testOrigin}${path}?member=private-query&read=private-read`))
      expect(answer.status).toBe(404)
      const logged = yield* loggedSince(mark)
      expect(logged).toContain('"http.url":"/api/model/catalog/member/REDACTED"')
      expect(logged).not.toContain("private-legacy")
      expect(logged).not.toContain("private-query")
      expect(logged).not.toContain("private-read")
    })
  )
})
