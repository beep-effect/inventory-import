/**
 * SETTINGS. Every setting and secret the server reads is declared here, as an `effect/Config`, and nowhere else reads
 * the environment. The Worker builds a ConfigProvider from its `env` (WorkerApp.layer.ts); a test passes its own. Secrets
 * are `Config.Redacted`: printed, logged or serialised they read "<redacted>", and only `Redacted.value` at the one
 * call that needs the key opens them. Each variable, with its valid values, is listed in `.dev.vars.example`.
 *
 * **Details**
 *
 * The browser never reads these. Its configuration exposes only public `VITE_*` flags.
 *
 * The logging settings (`LOG_LEVEL`, `LOG_FORMAT`) are `logSettings` of `@beep/observability/Logging`, which both
 * Workers read.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { traceSamplingRate } from "@inventory/model-app/TraceSampling"

import { OptionalUrl } from "../api/Settings.schema.ts"

/**
 * An address setting: unset or empty is none, anything else must be a URL.
 *
 * @category constructors
 */
export const optionalUrl = (name: string) => Config.schema(OptionalUrl, name).pipe(Config.withDefault(O.none<URL>()))

/**
 * The address for the Worker's per-request Effect DevTools client: `EFFECT_DEVTOOLS_URL`, the DevTools server's
 * WebSocket address (`ws://localhost:34437`, where the editor extension listens). Unset, the default: off. Read by a
 * development build only; a production build has no DevTools client in the Worker at all.
 *
 * @category constants
 */
export const devToolsSettings = optionalUrl("EFFECT_DEVTOOLS_URL")

/** Decode escaped OTLP header values and accept literal values the same way as the browser relay. */
const OtlpHeaderValue = S.Union([S.Trim.pipe(S.decodeTo(S.StringFromUriComponent)), S.Trim]).annotate({
  description: "A header value in the collector settings."
})

/** A header's name, in lower case: OpenTelemetry's names are read without regard to case. */
const HeaderName = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toLowerCase(), encode: SchemaGetter.passthrough() })
)

/** OpenTelemetry's headers setting (`name=value,name=value`), split into its entries, names lower-cased, both trimmed. */
const OtlpHeaders = S.String.pipe(
  S.decodeTo(S.Record(HeaderName, OtlpHeaderValue), {
    decode: SchemaGetter.splitKeyValue({ separator: ",", keyValueSeparator: "=", trim: true, keepEmptyValues: true }),
    encode: SchemaGetter.joinKeyValue({ separator: ",", keyValueSeparator: "=" })
  })
).annotate({ description: "The collector's headers in OpenTelemetry's comma-separated form." })

/**
 * Settings for exporting telemetry to an OTLP collector. Run `bun run telemetry` to start one locally.
 *
 * **Details**
 *
 * - `OTEL_EXPORTER_OTLP_ENDPOINT`: the collector's OTLP over HTTP address (`http://localhost:4318` for the local
 *   stack). Unset, the default: off, and nothing is built or sent. Set, the Worker's and the browser's traces, metrics
 *   and logs go there; the browser's through the app's own /api/otlp.
 * - `OTEL_EXPORTER_OTLP_HEADERS`: the headers the collector asks for, in OpenTelemetry's form
 *   (`authorization=Bearer%20x`). Unset, the default: none. Both the Worker's exporters and the browser relay send
 *   them to the collector. The page never holds it.
 * - `TELEMETRY_TRACE_SAMPLING_RATE`: the stage's rate, also used by Cloudflare. Default 1.
 * - `OTEL_SERVICE_NAME`: the service name the Worker's carry. Default `inventory`; the browser's are `inventory-web`.
 *
 * @category constants
 */
export const telemetrySettings = Config.all({
  endpoint: optionalUrl("OTEL_EXPORTER_OTLP_ENDPOINT"),
  headers: Config.schema(OtlpHeaders.pipe(S.Redacted), "OTEL_EXPORTER_OTLP_HEADERS").pipe(
    Config.withDefault(Redacted.make<R.ReadonlyRecord<string, string>>(R.empty<string, string>()))
  ),
  traceSamplingRate,
  serviceName: Config.String("OTEL_SERVICE_NAME").pipe(Config.withDefault("inventory"))
})
