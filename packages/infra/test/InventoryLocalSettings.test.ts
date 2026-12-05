/**
 * Decode the actual environment binding used by supervised local Workers.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertFailure } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import { localWorkerSettings } from "@beep/infra/InventoryLocal"

const dotEnv = Layer.merge(
  Path.layer,
  FileSystem.layerNoop({
    exists: () => Effect.succeed(true),
    readFileString: () =>
      Effect.succeed(
        "OTEL_EXPORTER_OTLP_ENDPOINT=https://collector.example.test\nOTEL_EXPORTER_OTLP_HEADERS=authorization=synthetic"
      )
  })
)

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
