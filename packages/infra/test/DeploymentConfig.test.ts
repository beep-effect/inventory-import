/**
 * Deploy settings keep supplied text byte for byte and preserve the provider's failures.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertExitFailure, assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Alchemy from "alchemy"

import { IncompleteCacheSettings } from "@beep/infra/TurboCache"

import {
  accountIdOf,
  exactTrueOf,
  exactTrueText,
  httpAddressOf,
  inWorkflow,
  loginOf,
  nonBlankTextOf,
  redactedTextOf,
  refusalsAsConfig,
  secretOf,
  signUpListOf,
  textOf
} from "../src/internal/deployment.ts"
import { stagingCloudflareConfig } from "../src/internal/staging.ts"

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
      BAD_SIGN_UP: "first@example.test,,  second@localhost",
      GOOD_SIGN_UP: " First@Example.Test,  second@example.test ",
      PADDED: "  https://cache.example.test "
    }
  })
)

const stagingConfig = {
  STAGING_DEPLOY_ENABLED: "true",
  STAGING_CLOUDFLARE_ACCOUNT_ID: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  PREVIEW_CLOUDFLARE_ACCOUNT_ID: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  PRODUCTION_CLOUDFLARE_ACCOUNT_ID: "cccccccccccccccccccccccccccccccc",
  STAGING_CLOUDFLARE_API_TOKEN: "synthetic-staging-token",
  CLOUDFLARE_ACCOUNT_ID: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  CLOUDFLARE_API_TOKEN: "synthetic-preview-token"
}

describe("staging Cloudflare authentication", () => {
  it.effect.each([
    {
      stage: "staging",
      account: stagingConfig.STAGING_CLOUDFLARE_ACCOUNT_ID,
      token: stagingConfig.STAGING_CLOUDFLARE_API_TOKEN
    },
    {
      stage: "pr-42",
      account: stagingConfig.CLOUDFLARE_ACCOUNT_ID,
      token: stagingConfig.CLOUDFLARE_API_TOKEN
    }
  ])(
    "supplies the account and token that Alchemy reads for $stage",
    Effect.fnUntraced(function* ({
      stage,
      account,
      token
    }: {
      readonly stage: string
      readonly account: string
      readonly token: string
    }): Effect.fn.Return<void, Config.ConfigError> {
      const config = yield* stagingCloudflareConfig.pipe(
        refusalsAsConfig,
        Effect.provideService(Alchemy.Stage, stage),
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(stagingConfig))
      )
      const resolvedAccount = yield* accountIdOf("CLOUDFLARE_ACCOUNT_ID").parse(config)
      const resolvedToken = yield* secretOf("CLOUDFLARE_API_TOKEN").parse(config)
      expect(resolvedAccount).toBe(account)
      assertSome(resolvedToken, Redacted.make(token))
    })
  )

  it.effect.each([
    { env: R.singleton("STAGING_DEPLOY_ENABLED", "false"), setting: "STAGING_DEPLOY_ENABLED" },
    { env: R.singleton("STAGING_CLOUDFLARE_API_TOKEN", " \t "), setting: "STAGING_CLOUDFLARE_API_TOKEN" },
    { env: R.singleton("STAGING_CLOUDFLARE_ACCOUNT_ID", ""), setting: "STAGING_CLOUDFLARE_ACCOUNT_ID" },
    {
      env: R.singleton("STAGING_CLOUDFLARE_ACCOUNT_ID", stagingConfig.PREVIEW_CLOUDFLARE_ACCOUNT_ID),
      setting: "three different Cloudflare accounts"
    },
    {
      env: R.singleton("STAGING_CLOUDFLARE_ACCOUNT_ID", stagingConfig.PRODUCTION_CLOUDFLARE_ACCOUNT_ID),
      setting: "three different Cloudflare accounts"
    }
  ])(
    "refuses staging credentials before provider or state access when missing $setting",
    Effect.fnUntraced(function* ({
      env,
      setting
    }: {
      readonly env: R.ReadonlyRecord<string, string>
      readonly setting: string
    }): Effect.fn.Return<void> {
      const config = yield* stagingCloudflareConfig.pipe(
        refusalsAsConfig,
        Effect.provideService(Alchemy.Stage, "staging"),
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ ...stagingConfig, ...env })),
        Effect.result
      )
      expect(Result.mapError(config, (error) => Str.includes(error.message, setting))).toEqual(Result.fail(true))
    })
  )
})

layer(provider)("deploy settings", (it) => {
  it.effect(
    "preserves invitation bytes and refuses a bad entry by position",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const accepted = yield* signUpListOf("GOOD_SIGN_UP")
      expect(O.map(accepted, Redacted.value)).toEqual(O.some(" First@Example.Test,  second@example.test "))
      const refusal = yield* Effect.result(signUpListOf("BAD_SIGN_UP"))
      assertFailure(
        Result.mapError(refusal, (error) => [
          Str.includes(
            error.message,
            "SIGN_UP entry 2 is not a valid email address. Correct that entry and deploy again."
          ),
          Str.includes(error.message, "@")
        ]),
        [true, false]
      )
    })
  )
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

/** What a setting the deploy refuses said, read from the ConfigError's words; a value read without one says so. */
const refusedWords = <A>({
  read,
  env
}: {
  readonly read: Config.Config<A>
  readonly env: Record<string, string>
}): Effect.Effect<string> =>
  read
    .parse(ConfigProvider.fromEnv({ preserveEmptyStrings: true, env }))
    .pipe(Effect.match({ onFailure: (error) => error.message, onSuccess: () => "read without a refusal" }))

describe("settings decoded where they are read, a refusal naming the variable", () => {
  it.effect.each([
    { CI: "", workflow: false },
    { CI: "false", workflow: false },
    { CI: "0", workflow: false },
    { CI: "true", workflow: true },
    { CI: "github", workflow: true },
    { CI: " ", workflow: true }
  ])(
    "reads CI=$CI one way, as the references step does: a workflow is $workflow",
    Effect.fnUntraced(function* ({
      CI,
      workflow
    }: {
      readonly CI: string
      readonly workflow: boolean
    }): Effect.fn.Return<void, Config.ConfigError> {
      const read = yield* inWorkflow.parse(
        ConfigProvider.fromEnv({ preserveEmptyStrings: true, env: R.singleton("CI", CI) })
      )
      expect(read).toBe(workflow)
    })
  )

  it.effect(
    "is no workflow when CI is not set",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const read = yield* inWorkflow.parse(ConfigProvider.fromEnv({ env: {} }))
      expect(read).toBe(false)
    })
  )

  it.effect(
    "takes a Cloudflare account id of 32 lower-case hex digits",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const id = "0123456789abcdef0123456789abcdef"
      const read = yield* accountIdOf("ACCOUNT").parse(ConfigProvider.fromEnv({ env: R.singleton("ACCOUNT", id) }))
      expect(read).toBe(id)
    })
  )

  it.effect.each(["", " ", "abc", "0123456789ABCDEF0123456789ABCDEF", " 0123456789abcdef0123456789abcdef"])(
    "refuses the account id %j, naming its variable",
    Effect.fnUntraced(function* (value: string): Effect.fn.Return<void> {
      const words = yield* refusedWords({
        read: accountIdOf("PRODUCTION_CLOUDFLARE_ACCOUNT_ID"),
        env: R.singleton("PRODUCTION_CLOUDFLARE_ACCOUNT_ID", value)
      })
      expect(words).toContain("PRODUCTION_CLOUDFLARE_ACCOUNT_ID")
    })
  )

  it.effect(
    "takes a GitHub login",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const read = yield* loginOf("APPROVER").parse(
        ConfigProvider.fromEnv({ env: R.singleton("APPROVER", "octo-cat9") })
      )
      expect(read).toBe("octo-cat9")
    })
  )

  it.effect.each(["", " ", "-octocat", "octo--cat", "octo cat", "octocat-", Str.repeat(40)("a")])(
    "refuses the login %j, naming its variable",
    Effect.fnUntraced(function* (value: string): Effect.fn.Return<void> {
      const words = yield* refusedWords({
        read: loginOf("PRODUCTION_APPROVER"),
        env: R.singleton("PRODUCTION_APPROVER", value)
      })
      expect(words).toContain("PRODUCTION_APPROVER")
    })
  )

  it.effect(
    "reads an http or https address byte for byte, and blank text or none as no address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
      const provider = ConfigProvider.fromEnv({
        preserveEmptyStrings: true,
        env: {
          SECURE: "https://cache.example.test",
          PLAIN: "http://127.0.0.1:8080",
          BAD_SIGN_UP: "first@example.test,,  second@localhost",
          GOOD_SIGN_UP: " First@Example.Test,  second@example.test ",
          PADDED: "  https://cache.example.test ",
          EMPTY: "",
          SPACES: " \t "
        }
      })
      const read = (variable: string) => httpAddressOf(variable).parse(provider)
      const secure = yield* read("SECURE")
      const plain = yield* read("PLAIN")
      const padded = yield* read("PADDED")
      const empty = yield* read("EMPTY")
      const spaces = yield* read("SPACES")
      const unset = yield* read("UNSET")
      assertSome(secure, "https://cache.example.test")
      assertSome(plain, "http://127.0.0.1:8080")
      assertSome(padded, "  https://cache.example.test ")
      assertNone(empty)
      assertNone(spaces)
      assertNone(unset)
    })
  )

  it.effect.each(["cache.example", "ftp://cache.example.test", "https://cache.example.test:65536", "https://"])(
    "refuses the address %j, naming its variable",
    Effect.fnUntraced(function* (value: string): Effect.fn.Return<void> {
      const words = yield* refusedWords({
        read: httpAddressOf("TURBO_CACHE_API"),
        env: R.singleton("TURBO_CACHE_API", value)
      })
      expect(words).toContain("TURBO_CACHE_API")
    })
  )
})
