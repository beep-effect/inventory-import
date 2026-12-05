/**
 * Logging and error reporting for the API.
 * The one thing a reader must not break: span exporters belong to the request that owns their connection.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpMiddleware from "effect/http/HttpMiddleware"
import * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as UrlParams from "effect/http/UrlParams"

import * as Logging from "@beep/observability/Logging"

import { typedItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { ApiSegment, HostedModel, memberPathOf, modelLiveReadParam } from "@inventory/model-app/HostedModel"

import { modelLiveMemberParam, modelRoutePrefix } from "../api/Model.contract.ts"
import { otlpPrefix } from "../api/Otlp.contract.ts"

/**
 * The query parameters whose value a request's span writes as `REDACTED`: Effect's own (cloud signatures), and the
 * ones that carry user input or a model live-read payload, named by the contract that declares them. A custom list replaces Effect's, so its
 * defaults are listed first.
 *
 * @category layers
 */
export const RedactedParams = Layer.succeed(UrlParams.CurrentRedactedNames, [
  ...UrlParams.CurrentRedactedNames.defaultValue(),
  ...typedItemQueryParams,
  modelLiveReadParam,
  "row"
])

const decodePathSegment = O.liftThrowable(decodeURIComponent)
const modelPrefixPattern = new RegExp(`^${modelRoutePrefix}$`, "i")
const memberSegmentPattern = new RegExp(`^${ApiSegment.Enum.member}$`, "i")

/** Keep only a declared model and its canonical member route in a model request's diagnostic path. */
const modelDiagnosticPath = (path: string): O.Option<string> => {
  const segments = A.filter(Str.split(Str.split(path, /[;#]/)[0], "/"), Str.isNonEmpty)
  const prefix = O.map(
    O.all([O.flatMap(A.get(segments, 0), decodePathSegment), O.flatMap(A.get(segments, 1), decodePathSegment)]),
    ([first, second]) => `/${first}/${second}`
  )
  if (!O.exists(prefix, (text) => modelPrefixPattern.test(text))) return O.none()
  const model = A.get(segments, 2)
  if (O.isNone(model)) return O.some(modelRoutePrefix)

  const hosted = O.flatMap(decodePathSegment(model.value), S.decodeUnknownOption(HostedModel))
  const route = O.flatMap(A.get(segments, 3), decodePathSegment)
  if (O.isNone(hosted) || !O.exists(route, (name) => memberSegmentPattern.test(name))) {
    return O.some(`${modelRoutePrefix}/REDACTED`)
  }
  const canonical = `${modelRoutePrefix}${memberPathOf(hosted.value)}`
  return O.some(O.isNone(A.get(segments, 4)) ? canonical : `${canonical}/REDACTED`)
}

/** The path before the query. Web requests enter Effect with a relative URL. */
const modelRequestPath = (request: HttpServerRequest.HttpServerRequest) =>
  modelDiagnosticPath(Str.split(request.url, "?")[0])

/** The server already reported the original failure with the application's diagnostic path. */
class ReportedHttpFailure extends HttpServerError.HttpServerError {
  override get [ErrorReporter.ignore](): boolean {
    return true
  }
}

/** Keep the failure kind and status in the response log without serializing the router's original request. */
const reportingFailure =
  (request: HttpServerRequest.HttpServerRequest) =>
  <E>(error: E): E | HttpServerError.HttpServerError =>
    HttpServerError.isHttpServerError(error)
      ? new ReportedHttpFailure({
          reason: Match.valueTags(error.reason, {
            RouteNotFound: () => new HttpServerError.RouteNotFound({ request }),
            RequestParseError: ({ reason }) =>
              new HttpServerError.RequestParseError({ request, ...R.getSomes({ reason: O.fromUndefinedOr(reason) }) }),
            InternalError: () => new HttpServerError.InternalError({ request }),
            ResponseError: ({ response }) => new HttpServerError.ResponseError({ request, response })
          })
        })
      : error

/**
 * Log and trace a model response using a bounded address. Effect captures its request before running the handler,
 * so the logger and tracer get the diagnostic view and the router still gets the request the caller sent.
 *
 * @category combinators
 */
export const requestLogging = Effect.fnUntraced(function* <E, R>(
  http: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R | HttpServerRequest.HttpServerRequest>
): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  E | HttpServerError.HttpServerError,
  R | HttpServerRequest.HttpServerRequest
> {
  const request = yield* HttpServerRequest.HttpServerRequest
  const path = modelRequestPath(request)
  if (O.isNone(path)) return yield* HttpMiddleware.logger(http)

  const names = yield* UrlParams.CurrentRedactedNames
  const query = Str.slice(Str.split(request.url, "?")[0].length)(request.url)
  const reporting = request.modify({
    url: UrlParams.redactUrl(`${path.value}${query}`, [...names, modelLiveMemberParam])
  })
  return yield* http.pipe(
    Effect.provideService(HttpServerRequest.HttpServerRequest, request),
    Effect.mapError(reportingFailure(reporting)),
    HttpMiddleware.logger,
    HttpMiddleware.tracer,
    Effect.provideService(HttpServerRequest.HttpServerRequest, reporting),
    Effect.provideService(HttpMiddleware.TracerDisabledWhen, () => false)
  )
})

/**
 * Logging and error reporting for the API.
 *
 * **Details**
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
 *
 * @category layers
 */
export const layer = (options: { readonly production: boolean }) =>
  Layer.mergeAll(
    Logging.layer(options),
    RedactedParams,
    Layer.succeed(Logging.RequestLogPath, modelDiagnosticPath),
    Layer.succeed(
      HttpMiddleware.TracerDisabledWhen,
      (request) => Str.startsWith(otlpPrefix)(request.url) || O.isSome(modelRequestPath(request))
    )
  )
