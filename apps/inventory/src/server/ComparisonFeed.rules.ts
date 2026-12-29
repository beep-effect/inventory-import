/**
 * What a browser may ask of the inventory feed, and what goes to Electric and back. The browser says only how far it
 * has read. The table, the columns, the organization and its build are the server's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Mac from "effect/crypto/Mac"
import * as Headers from "effect/http/Headers"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { ComparisonScope } from "@inventory/catalog-domain/Comparison/values/ComparisonScope.value"

import { $I } from "../internal/identity.ts"
import type { ComparisonFeedSettings } from "./ComparisonFeed.config.ts"

/**
 * Where the feed answers. `relay` is for the relay command alone.
 *
 * @category constants
 */
export const feedPaths = {
  available: "/api/inventory-comparison/available",
  shape: "/api/inventory-comparison/shape",
  head: "/api/inventory-comparison/head",
  relay: "/api/inventory-comparison/relay"
} as const

const place = S.String.check(S.isPattern(/^[\w-]{1,128}$/))

/**
 * How far a browser has read the feed
 *
 * **Details**
 *
 * Anything else in the address refuses the request, so a reader cannot name another table,
 * filter, log or subset.
 *
 * @see {@link ShapeQuestion.Encoded} for keys such as `offset` and `handle`
 * @category models
 */
export class ShapeQuestion extends S.Opaque<ShapeQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: S.String.check(S.isPattern(/^(-1|\d{1,20}_(\d{1,20}|inf))$/)).pipe(
      S.annotateKey({ description: "The last place read; -1 before the first" })
    ),
    handle: S.optionalKey(place).pipe(S.annotateKey({ description: "The Shape the place belongs to" })),
    // literal-case: Electric's own spelling of its parameter.
    live: S.optionalKey(S.Literal("true")).pipe(S.annotateKey({ description: "Wait for the next change" })),
    cursor: S.optionalKey(S.String.check(S.isPattern(/^\d{1,20}$/))).pipe(
      S.annotateKey({ description: "What Electric gave the last request that waited" })
    ),
    expired_handle: S.optionalKey(place).pipe(S.annotateKey({ description: "A Shape Electric no longer has" })),
    "cache-buster": S.optionalKey(S.String.check(S.isPattern(/^[\w.-]{1,64}$/))).pipe(
      S.annotateKey({ description: "Tells a retry from the request before it" })
    )
  }).pipe($I.annotate("ShapeQuestion", { description: "How far a browser has read the feed" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this, { onExcessProperty: "error" })
}

export declare namespace ShapeQuestion {
  /**
   * The question as the address holds it.
   *
   * @see {@link ShapeQuestion} for the schema that checks keys such as `offset` and `handle`
   * @category models
   */
  export interface Encoded {
    readonly offset: string
    readonly handle?: string
    readonly live?: "true"
    readonly cursor?: string
    readonly expired_handle?: string
    readonly "cache-buster"?: string
  }
}

/** Electric reads these as SQL names: without the quotes PostgreSQL folds them to lower case. */
const table = '"comparisonRow"'
const columns = '"organizationId",generation,kind,item,body'

/**
 * The question put to Electric for one organization's published build.
 *
 * @category constructors
 */
export const shapeRequest = ({
  settings,
  scope,
  question
}: {
  readonly settings: ComparisonFeedSettings
  readonly scope: ComparisonScope
  readonly question: ShapeQuestion
}): HttpClientRequest.HttpClientRequest =>
  HttpClientRequest.get(new URL("/v1/shape", settings.electric)).pipe(
    HttpClientRequest.setUrlParams(Struct.assign({}, question)),
    HttpClientRequest.setUrlParams({
      table,
      columns,
      replica: "full",
      where: '"organizationId" = $1 AND generation = $2',
      // Redacted, so no trace or error names them.
      "params[1]": Redacted.make(scope.organizationId),
      "params[2]": Redacted.make(scope.generation),
      secret: settings.electricSecret
    })
  )

/** Data, nothing new, an unknown place, and "fetch it again". Any other answer is a fault behind this server. */
const passed = [200, 204, 400, 409]

const isPassedHeader = (name: string) => name === "content-type" || Str.startsWith("electric-")(name)

/**
 * Electric's answer for the browser: its rows and the headers its client reads.
 *
 * **Details**
 *
 * Electric lets shared caches keep its answers and any site read them, so none of its other headers pass. The text of
 * a 400 can quote the filter and is replaced.
 *
 * @category converting
 */
export const shapeAnswer = ({
  response,
  body
}: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly body: Uint8Array
}): HttpServerResponse.HttpServerResponse => {
  const { status } = response
  if (!A.contains(passed, status)) return HttpServerResponse.empty({ status: 503 })
  if (status === 400) return HttpServerResponse.text("The place could not be continued.", { status })
  const headers = R.filter<string, string>(response.headers, (_, name) => isPassedHeader(name))
  return status === 204
    ? HttpServerResponse.empty({ status, headers })
    : HttpServerResponse.uint8Array(body, { status, headers })
}

const encoder = new TextEncoder()
const bearer = "Bearer "
const loopback = ["127.0.0.1", "::1"]

/**
 * Whether a caller is this computer's relay: it came to the preview's own loopback origin, from a loopback address
 * where the platform names one, with the relay's secret.
 *
 * @category predicates
 */
export const isRelay = ({
  request,
  origin,
  secret
}: {
  readonly request: { readonly url: URL; readonly headers: Headers.Headers }
  readonly origin: string
  readonly secret: Redacted.Redacted<string>
}): boolean => {
  const isElsewhere = O.exists(
    Headers.get(request.headers, "cf-connecting-ip"),
    (address) => !A.contains(loopback, address)
  )
  const isSecretShown = O.exists(
    Headers.get(request.headers, "authorization"),
    (shown) =>
      Str.startsWith(bearer)(shown) &&
      Mac.timingSafeEqual(encoder.encode(Str.slice(bearer.length)(shown)), encoder.encode(Redacted.value(secret)))
  )
  return request.url.origin === origin && !isElsewhere && isSecretShown
}
