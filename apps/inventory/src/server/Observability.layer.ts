/**
 * Logging and error reporting for the API.
 * The one thing a reader must not break: span exporters belong to the request that owns their connection.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as UrlParams from "effect/http/UrlParams"

import * as Logging from "@beep/observability/Logging"

import { typedItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { modelLiveReadParam } from "@inventory/model-app/HostedModel"

/**
 * The query parameters whose value a request's span writes as `REDACTED`: Effect's own (cloud signatures), and the
 * ones that carry user input or a model live-read payload, named by the contract that declares them. A custom list replaces Effect's, so its
 * defaults are listed first.
 */
export const RedactedParams = Layer.succeed(UrlParams.CurrentRedactedNames, [
  ...UrlParams.CurrentRedactedNames.defaultValue(),
  ...typedItemQueryParams,
  modelLiveReadParam,
  "row"
])

/**
 * Logging and error reporting for the API.
 *
 * Spans and log annotations come for free: every `Effect.fn("Name")` and every HTTP request is a span, and the
 * identity middleware stamps every span and log line inside a request with the actor and organization ids (never a
 * name). This layer decides the rest from two settings (src/server/Settings.config.ts):
 *
 * - `LOG_LEVEL`: All, Trace, Debug, Info, Warn, Error, Fatal or None. Default Info.
 * - `LOG_FORMAT`: pretty, json, logfmt or structured. Default pretty in development, json in production, which is
 *   what Cloudflare's Workers Logs indexes (`observability` is enabled in wrangler.jsonc).
 *
 * The loggers, the reporter and the settings are `@beep/observability/Logging`, which the model's Worker installs too:
 * every line carries the trace and span ids of its span, and each line is also an event on that span.
 *
 * And it reports failures: Effect's HTTP layer hands every failed request to the configured error reporters, and
 * `logReporter` writes each as one log line: a defect with `Cause.pretty`, a refusal with no stack.
 *
 * Teardown: a Worker isolate is evicted without a shutdown hook, so layer finalizers never run there. Nothing here
 * holds a resource that needs one: loggers write to the console synchronously, and request-scoped resources close
 * with their request. In Node (tests), `HttpRouter.toWebHandler`'s `dispose` closes the layer and runs finalizers.
 *
 * And it keeps what a person typed out of the request's span: Effect's HTTP span records the query string, so the
 * search, filters and row selectors are redacted there (`RedactedParams`), including malformed query values.
 *
 * Not here: anything that sends spans out of the Worker. A client or exporter built once for the isolate keeps a
 * connection and a batching fiber that belong to the first request, and the Workers runtime will not let a later
 * request wake them (measured on 2026-11-17: Effect DevTools built here connected, then delivered nothing after the
 * first request). They are built per request instead and finished under `waitUntil` (RequestTelemetry.service.ts), for both
 * OTLP and Effect DevTools. DevTools in development, with EFFECT_DEVTOOLS_URL, delivered every span of 8 requests
 * out of 8. The browser has its own client (src/web/Telemetry/DevTools.layer.ts, VITE_EFFECT_DEVTOOLS), and the Node
 * tests take one when EFFECT_DEVTOOLS_URL is set in the shell (test/server/support/app.ts).
 */
export const layer = (options: { readonly production: boolean }) => Layer.merge(Logging.layer(options), RedactedParams)
