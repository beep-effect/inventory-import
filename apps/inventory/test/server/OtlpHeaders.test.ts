/**
 * Collector headers use comma-separated entries. Header names are case-insensitive and values can
 * be literal or URI-encoded. Only the collector sees the decoded values.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { telemetrySettings } from "../../src/server/Settings.config.ts"

/** The headers the site would send to the collector. */
const headersOf = (headers: string) =>
  telemetrySettings.pipe(
    Effect.map((settings) => Redacted.value(settings.headers)),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ OTEL_EXPORTER_OTLP_HEADERS: headers })
    )
  )

it.effect(
  "reads named collector headers, preserving literal values and decoding escaped values",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
    const literal = yield* headersOf("x-team=a, Authorization=Bearer literal")
    const escaped = yield* headersOf("authorization=Bearer%20x")
    // Not a valid escape: read as it is written, by the union's literal member.
    const notEscaped = yield* headersOf("authorization=Bearer 100%")
    const absent = yield* headersOf("x-team=a")
    const blank = yield* headersOf("authorization= ")
    expect([literal, escaped, notEscaped, absent, blank]).toEqual([
      { "x-team": "a", authorization: "Bearer literal" },
      { authorization: "Bearer x" },
      { authorization: "Bearer 100%" },
      { "x-team": "a" },
      { authorization: "" }
    ])
  })
)
