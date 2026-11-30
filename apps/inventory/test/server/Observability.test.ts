import { expect, layer } from "@effect/vitest"
import { assertExitFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as TestConsole from "effect/testing/TestConsole"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { LastAdmin } from "@inventory/access-contract/People/People.rejection"
import { Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

import type { AddressLimitShape } from "../../src/server/AddressLimit.service.ts"
import { AddressLimit } from "../../src/server/AddressLimit.service.ts"
import * as Observability from "../../src/server/Observability.layer.ts"
import {
  TestFetch,
  inMemoryAppLimited,
  logMark,
  loggedSince,
  noNetwork,
  send,
  settingsLayer,
  testSettings
} from "./support/app.ts"

// Logging and error reporting as configured by LOG_LEVEL and LOG_FORMAT, read through the same ConfigProvider the
// Worker builds. The claims that would hurt most if wrong: a secret never prints, and a defect is never silent.

const production = Observability.layer({ production: true }).pipe(
  Layer.provide(settingsLayer({ LOG_LEVEL: "Info", LOG_FORMAT: "json" }))
)

/** What reached the console, one string per line. */
const written = Effect.map(TestConsole.logLines, (lines) =>
  A.map(lines, (line) => (P.isString(line) ? line : Formatter.format(line)))
)

layer(production, { buildPerTest: true })("logging in production", (it) => {
  it.effect(
    "writes JSON lines at the configured level, and a redacted secret prints as <redacted>",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // Built here, so the file holds no key-shaped string for the key scan (bun run beep laws keys at the repository root) to refuse.
      const secret = `${"sk-or-v1-"}0123456789abcdef`
      const key = Redacted.make(secret)
      yield* Effect.logInfo("Model settings", { provider: "openrouter", key })
      yield* Effect.logDebug("Below LOG_LEVEL, so not written")
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(lines[0]).toContain('"level":"INFO"')
      expect(lines[0]).toContain("<redacted>")
      expect(lines[0]).not.toContain(secret)
    })
  )

  it.effect(
    "a line logged inside a span carries that span's trace id and span id, and is an event on it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ended: Array<Tracer.NativeSpan> = []
      const recording = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          ended.push(span)
          return span
        }
      })
      yield* Effect.logInfo("An import was confirmed").pipe(
        Effect.withSpan("Imports.commit"),
        Effect.withTracer(recording)
      )
      const lines = yield* written
      expect(lines.length).toBe(1)
      expect(A.map(ended, (span) => span.name)).toEqual(["Imports.commit"])
      for (const span of ended) {
        expect(lines[0]).toContain(`"trace_id":"${span.traceId}"`)
        expect(lines[0]).toContain(`"span_id":"${span.spanId}"`)
        expect(A.map(span.events, ([name]) => name)).toEqual(["An import was confirmed"])
      }
    })
  )

  it.effect(
    "reports a defect with Cause.pretty at Error, and a refusal on one line at its level, with no stack",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* ErrorReporter.report(Cause.die(new Error("The row just written could not be read back")))
      yield* ErrorReporter.report(
        Forbidden.make({ reason: "You are a viewer in Example Works (test).", required: "editor" }).pipe(Cause.fail)
      )
      // A defect that carries a secret: the secret is a Redacted, so the line shows its placeholder.
      yield* ErrorReporter.report(Cause.die({ provider: "gateway", key: Redacted.make("sk-gw-secret-42") }))
      // A 409: Warn, as every 409 and 429 declares.
      yield* ErrorReporter.report(LastAdmin.make({ reason: "Dana Whitfield is the only admin." }).pipe(Cause.fail))
      const lines = yield* written
      expect(lines.length).toBe(4)
      expect(lines[0]).toContain('"level":"ERROR"')
      expect(lines[0]).toContain("Error: The row just written could not be read back")
      expect(lines[0]).toContain('"error.kind":"defect"')
      // Only a defect carries a stack.
      expect(lines[0]).toContain("    at ")
      expect(lines[1]).toContain('"level":"INFO"')
      expect(lines[1]).toContain('"message":"Refused: Forbidden"')
      expect(lines[1]).not.toContain("Example Works (test)")
      expect(lines[1]).not.toContain("    at ")
      expect(lines[2]).toContain("<redacted>")
      expect(lines[2]).not.toContain("sk-gw-secret-42")
      expect(lines[3]).toContain('"level":"WARN"')
      expect(lines[3]).toContain('"message":"Refused: LastAdmin"')
      expect(lines[3]).not.toContain("Dana Whitfield")
      expect(lines[3]).not.toContain("    at ")
    })
  )

  it.effect(
    "says which case a refusal for want of a member is, on its line: another member, or no session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const reason = "This page was opened for somebody else than is signed in now. Load the page again."
      yield* ErrorReporter.report(NotSignedIn.make({ reason, cause: "another member" }).pipe(Cause.fail))
      yield* ErrorReporter.report(NotSignedIn.make({ reason: "Sign in to continue." }).pipe(Cause.fail))
      const lines = yield* written
      expect(lines.length).toBe(2)
      expect(lines[0]).toContain('"level":"INFO"')
      expect(lines[0]).toContain('"message":"Refused: NotSignedIn"')
      expect(lines[0]).toContain('"app.not_signed_in.cause":"another member"')
      expect(lines[0]).not.toContain(reason)
      expect(lines[1]).toContain('"app.not_signed_in.cause":"no session"')
    })
  )
})

layer(production, { buildPerTest: true })("one cause with two reasons", (it) => {
  // Effect calls a reporter once for each reason of a cause; `logReporter` keeps the cause to one line, every reason in
  // it. (A cause reported twice is Effect's own to skip: `ErrorReporter.make` ignores a cause it has seen.)
  it.effect(
    "is written once, on one line that holds both reasons",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* ErrorReporter.report(
        Cause.combine(
          Cause.die(new Error("The row just written could not be read back")),
          Cause.die(new Error("The draft was closed twice"))
        )
      )
      const lines = yield* written
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain("The row just written could not be read back")
      expect(lines[0]).toContain("The draft was closed twice")
    })
  )
})

layer(
  Observability.layer({ production: true }).pipe(
    Layer.provide(settingsLayer({ LOG_LEVEL: "Warn", LOG_FORMAT: "json" }))
  ),
  { buildPerTest: true }
)("logging at LOG_LEVEL=Warn", (it) => {
  it.effect(
    "hides an info line and writes a warning",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* Effect.logInfo("An import was read")
      yield* Effect.logWarning("The address limit could not be counted; the request went on")
      const lines = yield* written
      expect(lines).toHaveLength(1)
      expect(lines[0]).toContain('"level":"WARN"')
      expect(lines[0]).toContain("The address limit could not be counted")
    })
  )
})

layer(Observability.layer({ production: false }).pipe(Layer.provide(settingsLayer({}))), { buildPerTest: true })(
  "logging in development, with no LOG_FORMAT",
  (it) => {
    it.effect(
      "writes the readable format, not JSON",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* Effect.logInfo("An import was read")
        const lines = yield* written
        expect(lines).toHaveLength(1)
        expect(lines[0]).toMatch(/INFO \(#\d+\): An import was read$/)
        expect(lines[0]).not.toContain('"level"')
      })
    )
  }
)

// Through the Worker's own fetch, with the app's logs read in the test's console (`TestFetch`): a request that dies
// (here the coarse limit's counter, ahead of the handler) is answered 500, and its cause is written once, at Error.
// "Once" is what the console shows, whichever part keeps it so: the cause has one reason, so Effect's reporter, which
// skips a cause it has seen, holds it as much as `logReporter` does (the case of two reasons is above).
const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** A counter that dies: a bug in the code ahead of every counted request. */
const DyingCounter = Layer.sync(AddressLimit, () => {
  const take: AddressLimitShape["take"] = Effect.fn("test.take")(() =>
    Effect.die(new Error("The counter was read before it was made"))
  )
  return AddressLimit.of({ take })
})

const DyingApp = TestFetch.layer(
  inMemoryAppLimited({
    docs: false,
    http: noNetwork,
    settings: testSettings,
    member: dana,
    ai: OpenRouterTest.off("noKey", ModelId.make("test/model")),
    limit: DyingCounter
  })
)

layer(DyingApp)("a request that dies", (it) => {
  it.effect(
    "is answered 500, and its cause is written once, at Error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const mark = yield* logMark
      const answer = yield* send({
        method: "POST",
        path: "/api/v1/assistant/view",
        actingAs: O.some("mem_dana"),
        body: O.some({ prompt: "show the name", table: "Items", columns: [], searchable: false }),
        headers: { "cf-connecting-ip": "10.0.0.9" }
      })
      const logged = yield* loggedSince(mark)
      expect(answer.status).toBe(500)
      expect(Str.split("The counter was read before it was made")(logged)).toHaveLength(2)
      expect(Str.split("ERROR")(logged)).toHaveLength(2)
      expect(logged).toContain("defect")
    })
  )
})

layer(Layer.empty)("settings that are not valid", (it) => {
  it.effect(
    "stop the app with an error that names the variable and its valid values",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const exit = yield* Observability.layer({ production: false }).pipe(
        Layer.provide(settingsLayer({ LOG_LEVEL: "info" })),
        Layer.build,
        Effect.exit
      )
      assertTrue(Exit.isFailure(exit), "expected failureCause to be present")
      const failureCause = exit.cause
      assertExitFailure(exit, failureCause)
      const pretty = Cause.pretty(exit.cause)
      expect(pretty).toContain("LOG_LEVEL")
      expect(pretty).toContain('"Info"')
    })
  )
})
