/**
 * Deploy settings keep supplied text byte for byte and preserve the provider's failures.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertExitFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { IncompleteCacheSettings } from "@beep/infra/TurboCache"

import {
  exactTrueOf,
  exactTrueText,
  nonBlankTextOf,
  redactedTextOf,
  refusalsAsConfig,
  secretOf,
  textOf
} from "../src/internal/Deployment.config.ts"

const provider = ConfigProvider.layer(
  ConfigProvider.fromEnv({
    preserveEmptyStrings: true,
    env: {
      EMPTY: "",
      TRUE: "true",
      FALSE: "false",
      ZERO: "0",
      YES: "yes",
      SPACES: " \t\u00a0 ",
      SECRET: "  synthetic secret\u00a0 ",
      PADDED: "  https://cache.example.test "
    }
  })
)

layer(provider)("deploy settings", (it) => {
  it.effect.each([
    { variable: "UNSET", enabled: false },
    { variable: "EMPTY", enabled: false },
    { variable: "TRUE", enabled: true },
    { variable: "FALSE", enabled: false },
    { variable: "ZERO", enabled: false },
    { variable: "YES", enabled: false },
    { variable: "SPACES", enabled: false }
  ])(
    "only enables an exact true flag ($variable)",
    Effect.fnUntraced(function* ({
      variable,
      enabled
    }: {
      readonly variable: string
      readonly enabled: boolean
    }): Effect.fn.Return<void, Config.ConfigError> {
      const flag = yield* exactTrueOf(variable)
      expect(flag).toBe(enabled)
    })
  )

  it.effect(
    "treats empty text as absent and preserves whitespace-only text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const unset = yield* textOf("UNSET")
      const empty = yield* textOf("EMPTY")
      const whitespace = yield* textOf("SPACES")
      assertNone(unset)
      assertNone(empty)
      assertSome(whitespace, " \t\u00a0 ")
    })
  )

  it.effect(
    "treats blank text as absent and preserves every byte of nonblank text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const unset = yield* nonBlankTextOf("UNSET")
      const empty = yield* nonBlankTextOf("EMPTY")
      const whitespace = yield* nonBlankTextOf("SPACES")
      const padded = yield* nonBlankTextOf("PADDED")
      assertNone(unset)
      assertNone(empty)
      assertNone(whitespace)
      assertSome(padded, "  https://cache.example.test ")
    })
  )

  it.effect(
    "filters blank secrets and preserves every byte of a nonblank secret",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const unset = yield* secretOf("UNSET")
      const empty = yield* secretOf("EMPTY")
      const whitespace = yield* secretOf("SPACES")
      const secret = yield* secretOf("SECRET")
      assertNone(unset)
      assertNone(empty)
      assertNone(whitespace)
      assertSome(secret, Redacted.make("  synthetic secret\u00a0 "))
      expect(Redacted.value(secret.value)).toBe("  synthetic secret\u00a0 ")
    })
  )

  it.effect(
    "reads text as a secret, absent only when empty, every byte kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const unset = yield* redactedTextOf("UNSET")
      const empty = yield* redactedTextOf("EMPTY")
      const whitespace = yield* redactedTextOf("SPACES")
      const secret = yield* redactedTextOf("SECRET")
      assertNone(unset)
      assertNone(empty)
      assertSome(whitespace, Redacted.make(" \t\u00a0 "))
      expect(Redacted.isRedacted(whitespace.value)).toBe(true)
      assertSome(secret, Redacted.make("  synthetic secret\u00a0 "))
      expect(Redacted.value(secret.value)).toBe("  synthetic secret\u00a0 ")
    })
  )
})

/** Each reader of a deploy setting, which must hand a failed source's error on. */
const readers: ReadonlyArray<{
  readonly reading: string
  readonly read: (variable: string) => Config.Config<unknown>
}> = [
  { reading: "text", read: textOf },
  { reading: "non-blank text", read: nonBlankTextOf },
  { reading: "a secret", read: secretOf },
  { reading: "text as a secret", read: redactedTextOf },
  { reading: "a flag", read: exactTrueOf }
]

const unavailable = new ConfigProvider.SourceError({ message: "synthetic config unavailable" })

layer(ConfigProvider.layer(ConfigProvider.make(() => Effect.fail(unavailable))))("failed config source", (it) => {
  it.effect.each(readers)(
    "propagates provider failure reading $reading",
    Effect.fnUntraced(function* ({ read }): Effect.fn.Return<void, Config.ConfigError> {
      const exit = yield* Effect.exit(read("SETTING"))
      assertExitFailure(exit, Cause.fail(new Config.ConfigError(unavailable)))
    })
  )
})

layer(ConfigProvider.layer(ConfigProvider.fromEnv({ env: { ON: exactTrueText(true), OFF: exactTrueText(false) } })))(
  "a flag written for a workflow",
  (it) => {
    it.effect(
      "reads back as it was written",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
        const on = yield* exactTrueOf("ON")
        const off = yield* exactTrueOf("OFF")
        expect([exactTrueText(true), on, off]).toEqual(["true", true, false])
      })
    )
  }
)

describe("a stack's refusals, handed to Alchemy", () => {
  it.effect(
    "a refusal becomes the ConfigError Alchemy prints: its words whole, the refusal its cause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refusal = IncompleteCacheSettings.make({ missing: ["TURBO_CACHE_WRITE_TOKEN"] })
      const exit = yield* refusal.pipe(Effect.fail, refusalsAsConfig, Effect.exit)
      assertExitFailure(
        exit,
        Cause.fail(new Config.ConfigError(new ConfigProvider.SourceError({ message: refusal.message, cause: refusal })))
      )
    })
  )

  it.effect(
    "a ConfigError passes unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const missing = new Config.ConfigError(unavailable)
      const exit = yield* Effect.fail(missing).pipe(refusalsAsConfig, Effect.exit)
      assertExitFailure(exit, Cause.fail(missing))
    })
  )
})
