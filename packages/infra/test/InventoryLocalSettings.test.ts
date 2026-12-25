/**
 * Decode the actual environment binding used by supervised local Workers.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import { localWorkerSettings } from "@beep/infra/InventoryLocal"

/** A stand-in for the app's `.dev.vars`, so no test reads the real one. */
const dotEnvOf = (lines: ReadonlyArray<string>) =>
  Layer.merge(
    Path.layer,
    FileSystem.layerNoop({
      exists: () => Effect.succeed(true),
      readFileString: () => Effect.succeed(A.join(lines, "\n"))
    })
  )

const dotEnv = dotEnvOf([
  "OTEL_EXPORTER_OTLP_ENDPOINT=https://collector.example.test",
  "OTEL_EXPORTER_OTLP_HEADERS=authorization=synthetic"
])

const configured = (port: string) =>
  Effect.provideService(
    localWorkerSettings,
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({
      env: { INVENTORY_MANAGED_OTLP_PORT: port }
    })
  )

layer(dotEnv)("local Worker telemetry settings", (it) => {
  it.effect(
    "explicit zero disables the managed collector and preserves configured settings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, FileSystem.FileSystem | Path.Path> {
      const settings = yield* configured("0")
      const endpoint = settings.OTEL_EXPORTER_OTLP_ENDPOINT
      const headers = settings.OTEL_EXPORTER_OTLP_HEADERS
      assertDefined(endpoint)
      assertDefined(headers)
      expect(Redacted.value(endpoint)).toBe("https://collector.example.test")
      expect(Redacted.value(headers)).toBe("authorization=synthetic")
    })
  )

  it.effect(
    "uses a managed loopback port without forwarding the configured header",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, FileSystem.FileSystem | Path.Path> {
      const settings = yield* configured("4318")
      const endpoint = settings.OTEL_EXPORTER_OTLP_ENDPOINT
      assertDefined(endpoint)
      expect(Redacted.value(endpoint)).toBe("http://127.0.0.1:4318")
      expect(settings.OTEL_EXPORTER_OTLP_HEADERS).toBeUndefined()
    })
  )

  it.effect(
    "rejects a port outside the TCP range",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path> {
      const invalid = yield* Effect.result(configured("65536"))
      assertFailure(
        Result.mapError(invalid, (error) => error instanceof Config.ConfigError),
        true
      )
    })
  )
})

layer(
  dotEnvOf([
    "TYPESAFE_AI_API_KEY=synthetic-score-key",
    "DISCORD_BOT_TOKEN=synthetic-channel-token",
    "DISCORD_CLIENT_ID=synthetic-discord-id",
    "DISCORD_CLIENT_SECRET=synthetic-discord-secret",
    "OPENROUTER_API_KEY="
  ])
)("local scoring and Discord settings", (it) => {
  it.effect(
    "reads the scoring key, the bot token and Discord's credentials, and leaves out a blank setting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, FileSystem.FileSystem | Path.Path> {
      const settings = yield* configured("0")
      expect(R.map(settings, Redacted.value)).toEqual({
        TYPESAFE_AI_API_KEY: "synthetic-score-key",
        DISCORD_BOT_TOKEN: "synthetic-channel-token",
        DISCORD_CLIENT_ID: "synthetic-discord-id",
        DISCORD_CLIENT_SECRET: "synthetic-discord-secret"
      })
    })
  )
})
