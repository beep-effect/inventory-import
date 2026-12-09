import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as TestConsole from "effect/testing/TestConsole"

import type { BetterAuthProps } from "@alchemy.run/better-auth/BetterAuth"
import { vi } from "vitest"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
/** The model adapter's configured console when the SDK invokes its diagnostic callback. */
import { UnknownValue } from "@beep/schema/Wire"

import { ModelLogging } from "../src/Telemetry.layer.ts"
import { modelAuth } from "./support/modelAuth.ts"

vi.mock("@alchemy.run/better-auth/BetterAuth", () => ({
  BetterAuth: (options: BetterAuthProps) =>
    Effect.succeed({
      getSession: () =>
        Effect.callback<null>((resume) =>
          queueMicrotask(() => {
            options.logger?.log?.("warn", "synthetic SDK text", { email: "private@example.test" })
            resume(Effect.succeed(null))
          })
        )
    })
}))

/** Build the adapter with the same logging layer as the Worker's session lookup. */
const loggingOn = (level: "Warn" | "Error") =>
  modelAuth({}).pipe(
    Layer.provide(ModelLogging),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ LOG_FORMAT: "json", LOG_LEVEL: level }))),
    Layer.provideMerge(TestConsole.layer)
  )

layer(loggingOn("Warn"), { buildPerTest: true })("model sign-in with warnings enabled", (it) => {
  it.effect(
    "writes the SDK warning as JSON with only the safe diagnostic message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError | S.SchemaError, BetterAuth> {
      const auth = yield* BetterAuth
      const session = yield* auth.session(new Headers())
      assertNone(session)
      const lines = yield* TestConsole.logLines
      expect(lines).toHaveLength(1)
      const line = yield* S.decodeUnknownEffect(S.String)(lines[0])
      const diagnostic = yield* UnknownValue.FromJson.decodeEffect(line)
      expect(diagnostic).toMatchObject({ level: "WARN", message: "Better Auth reported a diagnostic" })
      expect(line).not.toContain("synthetic SDK text")
      expect(line).not.toContain("private@example.test")
    }, Effect.scoped)
  )
})

layer(loggingOn("Error"), { buildPerTest: true })("model sign-in above the warning threshold", (it) => {
  it.effect(
    "suppresses the SDK warning during an asynchronous session lookup",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
      const auth = yield* BetterAuth
      const session = yield* auth.session(new Headers())
      assertNone(session)
      const lines = yield* TestConsole.logLines
      expect(lines).toEqual([])
    }, Effect.scoped)
  )
})
