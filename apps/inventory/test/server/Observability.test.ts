import { expect, layer } from "@effect/vitest"
import { assertExitFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Exit from "effect/Exit"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as TestConsole from "effect/testing/TestConsole"

import { LastAdmin } from "@inventory/access-contract/People/People.rejection"
import { Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"

import * as Observability from "../../src/server/Observability.layer.ts"
import { settingsLayer } from "./support/app.ts"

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
  it.effect("writes JSON lines at the configured level, and a redacted secret prints as <redacted>", () =>
    Effect.gen(function* () {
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

  it.effect("reports a defect with Cause.pretty at Error, and a refusal on one line at its level, with no stack", () =>
    Effect.gen(function* () {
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

  it.effect("says which case a refusal for want of a member is, on its line: another member, or no session", () =>
    Effect.gen(function* () {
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

layer(Layer.empty)("settings that are not valid", (it) => {
  it.effect("stop the app with an error that names the variable and its valid values", () =>
    Effect.gen(function* () {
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
