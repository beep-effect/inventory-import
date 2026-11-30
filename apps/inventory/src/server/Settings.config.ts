import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { traceSamplingRate } from "@inventory/model-app/TraceSampling"

// SETTINGS. Every setting and secret the server reads is declared here, as an `effect/Config`, and nowhere else reads
// the environment. The Worker builds a ConfigProvider from its `env` (worker.main.ts); a test passes its own. Secrets are
// `Config.Redacted`: printed, logged or serialised they read "<redacted>", and only `Redacted.value` at the one call
// that needs the key opens them. Each variable, with its valid values, is listed in `.dev.vars.example`.
//
// The browser never reads these. It sees only public `VITE_*` flags (src/web/lib/Api.runtime.ts).

// The logging settings (`LOG_LEVEL`, `LOG_FORMAT`) are `logSettings` of `@beep/observability/Logging`, which both
// Workers read.

/** An address setting: unset or blank is none, anything else must be a URL. */
export const optionalUrl = (name: string) =>
  Config.schema(S.Union([S.Literal(""), S.URL]), name).pipe(
    Config.withDefault(""),
    Config.map((url) => (P.isString(url) ? O.none() : O.some(url)))
  )

/**
 * The Worker's Effect DevTools client (src/server/RequestTelemetry.service.ts): `EFFECT_DEVTOOLS_URL`, the DevTools server's
 * WebSocket address (`ws://localhost:34437`, where the editor extension listens). Unset, the default: off. Read by a
 * development build only; a production build has no DevTools client in the Worker at all.
 */
export const devToolsSettings = optionalUrl("EFFECT_DEVTOOLS_URL")

/** Blank detection preserves the exact secret; only its presence is classified. */
const NonBlankKey = S.String.check(S.isPattern(/\S/)).annotate({
  identifier: "NonBlankKey",
  description: "A model key containing at least one non-whitespace character."
})

/** A key that is set but blank (`OPENROUTER_API_KEY=" "`) is the same as no key. */
const present = (key: O.Option<Redacted.Redacted<string>>) =>
  O.filter(key, (value) => value.pipe(Redacted.value, S.is(NonBlankKey)))

/**
 * The model settings. AI is on only when a key is set and `AI_ENABLED` is not false; otherwise every feature uses
 * its non-AI path and `/api/v1/system/status` says why.
 *
 * - `AI_ENABLED`: `true` or `false` (also yes/no, on/off, 1/0). Default `true`. `false` turns AI off with a key set.
 * - `AI_MODEL`: the vendor/model id asked first (wrangler.jsonc `vars`). Required.
 * - `AI_FALLBACK_MODELS`: comma-separated vendor/model ids OpenRouter tries, in order, when the first fails
 *   (OpenRouter's `models` list). Default: none.
 * - `OPENROUTER_API_KEY`: secret. An OpenRouter key; it also reports what a call cost.
 */
export const aiSettings = Config.all({
  enabled: Config.Boolean("AI_ENABLED").pipe(Config.withDefault(true)),
  model: Config.schema(S.Trim.check(S.isNonEmpty()), "AI_MODEL"),
  fallbackModels: Config.Array(S.Trim, "AI_FALLBACK_MODELS").pipe(
    Config.map(A.filter(Str.isNonEmpty)),
    Config.withDefault<ReadonlyArray<string>>([])
  ),
  openRouterKey: Config.Redacted("OPENROUTER_API_KEY").pipe(Config.option, Config.map(present))
})
/** The decoded model settings. */
export type AiSettings = Config.Success<typeof aiSettings>

const HeaderValue = S.Trim.check(S.isNonEmpty())

/** Decode escaped OTLP header values and accept literal values the same way as the browser relay. */
const OtlpAuthorization = S.Union([HeaderValue.pipe(S.decodeTo(S.StringFromUriComponent)), HeaderValue]).annotate({
  description: "A collector authorization value in the OTLP headers setting."
})

/** Read the collector's authorization from the standard comma-separated OTLP headers setting. */
const authorization = (headers: Redacted.Redacted<string>): O.Option<Redacted.Redacted<string>> =>
  headers.pipe(
    Redacted.value,
    Str.match(/(?:^|,)\s*authorization\s*=([^,]*)/i),
    O.flatMap((entry) => S.decodeUnknownOption(OtlpAuthorization)(entry[1])),
    O.map(Redacted.make)
  )

/**
 * Telemetry to a collector (src/server/Telemetry.layer.ts; `bun run telemetry` starts one locally).
 *
 * - `OTEL_EXPORTER_OTLP_ENDPOINT`: the collector's OTLP over HTTP address (`http://localhost:4318` for the local
 *   stack). Unset, the default: off, and nothing is built or sent. Set, the Worker's and the browser's traces, metrics
 *   and logs go there; the browser's through the app's own /api/otlp.
 * - `OTEL_EXPORTER_OTLP_HEADERS`: the header the collector asks for, in OpenTelemetry's form
 *   (`authorization=Bearer%20x`). Unset, the default: none. Both the Worker's exporters and the browser relay send
 *   it to the collector. The page never holds it.
 * - `TELEMETRY_TRACE_SAMPLING_RATE`: the stage's rate, also used by Cloudflare. Default 1.
 * - `OTEL_SERVICE_NAME`: the service name the Worker's carry. Default `inventory`; the browser's are `inventory-web`.
 */
export const telemetrySettings = Config.all({
  endpoint: optionalUrl("OTEL_EXPORTER_OTLP_ENDPOINT"),
  authorization: Config.Redacted("OTEL_EXPORTER_OTLP_HEADERS").pipe(
    Config.option,
    Config.map(O.flatMap(authorization))
  ),
  traceSamplingRate,
  serviceName: Config.String("OTEL_SERVICE_NAME").pipe(Config.withDefault("inventory"))
})
