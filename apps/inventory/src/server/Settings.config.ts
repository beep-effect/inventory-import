/**
 * SETTINGS. Every setting and secret the server reads is declared here, as an `effect/Config`, and nowhere else reads
 * the environment. The Worker builds a ConfigProvider from its `env` (WorkerApp.layer.ts); a test passes its own. Secrets
 * are `Config.Redacted`: printed, logged or serialised they read "<redacted>", and only `Redacted.value` at the one
 * call that needs the key opens them. Each variable, with its valid values, is listed in `.dev.vars.example`.
 *
 * **Details**
 *
 * The browser never reads these. It sees only public `VITE_*` flags (src/web/Runtime/Api.runtime.ts).
 *
 * The logging settings (`LOG_LEVEL`, `LOG_FORMAT`) are `logSettings` of `@beep/observability/Logging`, which both
 * Workers read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { ModelId } from "@beep/openrouter/OpenRouterModel"

import { traceSamplingRate } from "@inventory/model-app/TraceSampling"

import { OptionalUrl } from "../api/Settings.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * An address setting: unset or empty is none, anything else must be a URL.
 *
 * @category constructors
 */
export const optionalUrl = (name: string) => Config.schema(OptionalUrl, name).pipe(Config.withDefault(O.none<URL>()))

/**
 * The Worker's Effect DevTools client (src/server/RequestTelemetry.service.ts): `EFFECT_DEVTOOLS_URL`, the DevTools server's
 * WebSocket address (`ws://localhost:34437`, where the editor extension listens). Unset, the default: off. Read by a
 * development build only; a production build has no DevTools client in the Worker at all.
 *
 * @category constants
 */
export const devToolsSettings = optionalUrl("EFFECT_DEVTOOLS_URL")

/** Blank detection preserves the exact secret; only its presence is classified. */
const NonBlankKey = S.String.check(S.isPattern(/\S/)).pipe(
  $I.annotate("NonBlankKey", {
    description: "A model key containing at least one non-whitespace character."
  })
)

/** The model key: one that is set but blank (`OPENROUTER_API_KEY=" "`) is the same as no key; a key is kept exactly. */
const OpenRouterKey = S.String.pipe(
  S.decodeTo(
    S.String.pipe(S.Redacted, S.Option),
    SchemaTransformation.transform({
      decode: (key: string): O.Option<Redacted.Redacted<string>> =>
        O.map(O.liftPredicate(key, S.is(NonBlankKey)), (value) => Redacted.make(value)),
      encode: O.match({ onNone: () => "", onSome: Redacted.value })
    })
  )
).annotate({ description: "The OpenRouter key, none when it is unset or blank." })

/** The fallback models: comma-separated ids, each trimmed, a blank entry left out. */
const FallbackModels = S.String.pipe(
  S.decodeTo(S.Array(S.Trim), { decode: SchemaGetter.split(), encode: SchemaGetter.transform(A.join(",")) }),
  S.decodeTo(S.Array(ModelId), SchemaTransformation.transform({ decode: A.filter(Str.isNonEmpty), encode: identity }))
).annotate({ description: "The models OpenRouter falls back to, in order." })

/**
 * The model settings. AI is on only when a key is set and `AI_ENABLED` is not false; otherwise every feature uses
 * its non-AI path and `/api/v1/system/status` says why.
 *
 * **Details**
 *
 * - `AI_ENABLED`: `true` or `false` (also yes/no, on/off, 1/0). Default `true`. `false` turns AI off, with a key set or not.
 * - `AI_MODEL`: the vendor/model id asked first (wrangler.jsonc `vars`). Required.
 * - `AI_FALLBACK_MODELS`: comma-separated vendor/model ids OpenRouter tries, in order, when the first fails
 *   (OpenRouter's `models` list). Default: none.
 * - `OPENROUTER_API_KEY`: secret. An OpenRouter key; it also reports what a call cost.
 *
 * @category constants
 */
export const aiSettings = Config.all({
  enabled: Config.Boolean("AI_ENABLED").pipe(Config.withDefault(true)),
  model: Config.schema(S.Trim.check(S.isNonEmpty()).pipe(S.decodeTo(ModelId)), "AI_MODEL"),
  fallbackModels: Config.schema(FallbackModels, "AI_FALLBACK_MODELS").pipe(
    Config.withDefault<ReadonlyArray<ModelId>>([])
  ),
  openRouterKey: Config.schema(OpenRouterKey, "OPENROUTER_API_KEY").pipe(
    Config.withDefault(O.none<Redacted.Redacted<string>>())
  )
})
/**
 * The decoded model settings.
 *
 * @category models
 */
export type AiSettings = Config.Success<typeof aiSettings>

const HeaderValue = S.Trim.check(S.isNonEmpty())

/** Decode escaped OTLP header values and accept literal values the same way as the browser relay. */
const OtlpAuthorization = S.Union([HeaderValue.pipe(S.decodeTo(S.StringFromUriComponent)), HeaderValue]).annotate({
  description: "A collector authorization value in the OTLP headers setting."
})

/** A header's name, in lower case: OpenTelemetry's names are read without regard to case. */
const HeaderName = S.String.pipe(
  S.decodeTo(S.String, { decode: SchemaGetter.toLowerCase(), encode: SchemaGetter.passthrough() })
)

/** OpenTelemetry's headers setting (`name=value,name=value`), split into its entries, names lower-cased, both trimmed. */
const OtlpHeaders = S.String.pipe(
  S.decodeTo(S.Record(HeaderName, S.String), {
    decode: SchemaGetter.splitKeyValue({ separator: ",", keyValueSeparator: "=", trim: true }),
    encode: SchemaGetter.joinKeyValue({ separator: ",", keyValueSeparator: "=" })
  })
).annotate({ description: "The collector's headers in OpenTelemetry's comma-separated form." })

/** Read the collector's authorization from the standard comma-separated OTLP headers setting, its name in any case. */
const authorization = (headers: Redacted.Redacted<string>): O.Option<Redacted.Redacted<string>> =>
  headers.pipe(
    Redacted.value,
    S.decodeOption(OtlpHeaders),
    O.flatMap(R.get("authorization")),
    O.flatMap(S.decodeOption(OtlpAuthorization)),
    O.map(Redacted.make)
  )

/**
 * Telemetry to a collector (src/server/Telemetry.layer.ts; `bun run telemetry` starts one locally).
 *
 * **Details**
 *
 * - `OTEL_EXPORTER_OTLP_ENDPOINT`: the collector's OTLP over HTTP address (`http://localhost:4318` for the local
 *   stack). Unset, the default: off, and nothing is built or sent. Set, the Worker's and the browser's traces, metrics
 *   and logs go there; the browser's through the app's own /api/otlp.
 * - `OTEL_EXPORTER_OTLP_HEADERS`: the header the collector asks for, in OpenTelemetry's form
 *   (`authorization=Bearer%20x`). Unset, the default: none. Both the Worker's exporters and the browser relay send
 *   it to the collector. The page never holds it.
 * - `TELEMETRY_TRACE_SAMPLING_RATE`: the stage's rate, also used by Cloudflare. Default 1.
 * - `OTEL_SERVICE_NAME`: the service name the Worker's carry. Default `inventory`; the browser's are `inventory-web`.
 *
 * @category constants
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
