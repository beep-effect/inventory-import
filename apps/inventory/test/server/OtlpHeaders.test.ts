/**
 * The collector's authorization, read from OpenTelemetry's headers setting (`OTEL_EXPORTER_OTLP_HEADERS`,
 * src/server/Settings.config.ts): the `authorization` entry of a comma-separated list, its name in any case, its value
 * escaped or written as it is. The one thing not to break: a list with no authorization entry sends none.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { telemetrySettings } from "../../src/server/Settings.config.ts"

/** The authorization the settings read from `headers`, opened. */
const authorizationOf = (headers: string) =>
  telemetrySettings.pipe(
    Effect.map((settings) => O.map(settings.authorization, Redacted.value)),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ OTEL_EXPORTER_OTLP_HEADERS: headers })
    )
  )

it.effect(
  "reads the authorization entry, escaped or literal, its name in any case, and none when the list has none",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError> {
    const literal = yield* authorizationOf("x-team=a, Authorization=Bearer literal")
    const escaped = yield* authorizationOf("authorization=Bearer%20x")
    const absent = yield* authorizationOf("x-team=a")
    expect([literal, escaped, absent]).toEqual([O.some("Bearer literal"), O.some("Bearer x"), O.none()])
  })
)
