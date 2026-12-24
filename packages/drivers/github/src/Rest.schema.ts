/**
 * The route-keyed REST vocabulary: route literals, their parameter and response types, and the options a paginated
 * read accepts.
 *
 * **Details**
 *
 * Every type here is derived from `@octokit/types`' generated `Endpoints` map, so a route literal carries its
 * parameter and response shapes with it and no caller names a payload type by hand. The four schemas,
 * `RequestExtras`, `PageOptions`, `FetchFunction` and `RequestSettings`, are the only runtime values the module ships.
 *
 * @packageDocumentation
 */

import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { PaginatingEndpoints } from "@octokit/plugin-paginate-rest"
import type { Endpoints, RequestHeaders } from "@octokit/types"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./internal/identity.ts"

/**
 * Every REST route GitHub documents, as a `"<METHOD> <path>"` literal, for example `"GET /repos/{owner}/{repo}"`.
 *
 * **Details**
 *
 * This is the key the whole typed surface turns on. `@octokit/types` generates the `Endpoints` map from GitHub's own
 * OpenAPI description, so a route literal carries both its parameter shape and its response shape with it, and
 * neither a caller nor an implementation ever has to name a payload type by hand.
 *
 * The generated map is types only (`@octokit/types` ships no JavaScript at all), so leaning on it costs zero runtime
 * bytes.
 *
 * @category models
 */
export type Route = keyof Endpoints

const RestRequestHeaders = S.declare((u: unknown): u is RequestHeaders => P.isObject(u)).pipe(
  $I.annotate("RestRequestHeaders", { description: "Extra request headers, keyed by lowercase header name." })
)

/**
 * Transport knobs octokit accepts on any route, narrowed to the three this package allows.
 *
 * **Details**
 *
 * octokit's own `RequestParameters` carries an `[parameter: string]: unknown` index signature, so intersecting it
 * would silently accept every misspelled parameter. These three are the ones callers need: `headers` for a release
 * asset's `content-type` and the attestations API version pin, `mediaType.format` for raw content reads, and
 * `baseUrl` for the `uploads.github.com` host that release-asset uploads go to. Everything else a caller might reach
 * for is a real endpoint parameter and is already typed.
 *
 * Route parameters take {@link RequestExtras.Encoded}, the unbranded shape, so a caller writes the extras inline in an
 * object literal.
 *
 * **Example** (Request raw file content)
 *
 * ```ts
 * import { RequestExtras } from "@beep/github/Rest"
 *
 * RequestExtras.make({ mediaType: { format: "raw" } }).mediaType?.format // => "raw"
 * ```
 *
 * @see {@link RequestExtras.Encoded} for the `baseUrl`, `headers` and `mediaType` fields
 * @category models
 */
export class RequestExtras extends S.Opaque<RequestExtras, { readonly brand: unique symbol }>()(
  S.Struct({
    baseUrl: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Overrides the API host for this one request." })
    ),
    headers: S.optionalKey(RestRequestHeaders).pipe(
      S.annotateKey({ description: "Extra request headers. Keys must be lowercase." })
    ),
    mediaType: S.optionalKey(
      S.Struct({
        format: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The requested media-type format." }))
      })
    ).pipe(S.annotateKey({ description: 'Media-type negotiation, e.g. `{ format: "raw" }`.' }))
  }).pipe(
    $I.annotate("RequestExtras", {
      description: "Transport knobs octokit accepts on any route, narrowed to the three this package allows."
    })
  )
) {}

export declare namespace RequestExtras {
  /**
   * {@link RequestExtras} as it is encoded: the plain, unbranded extras shape every route's parameters accept, so a
   * caller can write them in an object literal.
   *
   * @see {@link RequestExtras} for the schema that checks the `baseUrl`, `headers` and `mediaType` fields
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly headers?: RequestHeaders
    readonly mediaType?: { readonly format?: string }
  }
}

/**
 * The parameters `Route` accepts: path, query and body parameters from GitHub's OpenAPI description, plus
 * {@link RequestExtras}.
 *
 * @category models
 */
export type Params<R extends Route> = Endpoints[R]["parameters"] & RequestExtras.Encoded

/**
 * The full response `Route` returns, including `status`, `headers` and `data`.
 *
 * @category models
 */
export type Response<R extends Route> = Endpoints[R]["response"]

/**
 * The `data` payload `Route` returns.
 *
 * **Details**
 *
 * Octokit returns an empty string for bodyless responses; OpenAPI describes their absent content as `never`.
 *
 * @category models
 */
export type Data<R extends Route> = R extends Route
  ? [Endpoints[R]["response"]["data"]] extends [never]
    ? ""
    : Endpoints[R]["response"]["data"]
  : never

/**
 * The subset of routes that paginate.
 *
 * **Details**
 *
 * Handing a non-paginating route to a paginating call is a compile error.
 *
 * Intersected with `Route` because `plugin-paginate-rest` generates its map from its own `@octokit/types` pin, which
 * can trail the one this package resolves; a route the newer map has deleted must not survive here as a key
 * `Endpoints` no longer indexes.
 *
 * @category models
 */
export type PaginatingRoute = keyof PaginatingEndpoints & Route

/**
 * One element of a paginating route's collection.
 *
 * **Details**
 *
 * Derived here rather than imported: `@octokit/plugin-paginate-rest` computes the same thing internally as
 * `GetResultsType`, but does not export it. The second branch covers the search-shaped endpoints whose payload is
 * `{ total_count, items }` rather than a bare array: octokit normalizes those to the inner array at runtime, and this
 * mirrors that at the type level.
 *
 * @category models
 */
export type Item<R extends PaginatingRoute> =
  PaginatingEndpoints[R]["response"]["data"] extends ReadonlyArray<infer T>
    ? T
    : PaginatingEndpoints[R]["response"]["data"] extends { readonly items: ReadonlyArray<infer T> }
      ? T
      : never

/**
 * How far a paginated read should go.
 *
 * **Details**
 *
 * Both fields are honored by every paginating method in this package. Unset, a read requests 100-item pages and walks
 * until GitHub stops.
 *
 * **Gotchas**
 *
 * `perPage` is validated, not clamped: GitHub caps a page at 100 and silently ignores anything larger, so a caller
 * asking for 250 has a bug whose arithmetic is already wrong. Failing at the boundary is cheaper than discovering it
 * in production.
 *
 * **Example** (Bound a paginated read)
 *
 * ```ts
 * import { PageOptions } from "@beep/github/Rest"
 *
 * PageOptions.make({ perPage: 25, maxPages: 2 }).maxPages // => 2
 * ```
 *
 * @see {@link PageOptions.Encoded} for the `perPage` and `maxPages` fields
 * @category models
 */
export class PageOptions extends S.Opaque<PageOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    perPage: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 100 }))).pipe(
      S.annotateKey({ description: "Items requested per page. GitHub's ceiling is 100." })
    ),
    maxPages: S.optionalKey(S.Int.check(S.isGreaterThan(0))).pipe(
      S.annotateKey({ description: 'Stop after this many pages. Absent means "until GitHub stops".' })
    )
  }).pipe($I.annotate("PageOptions", { description: "How far a paginated read should go." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Reads every page, 100 at a time: GitHub's maximum page size.
   *
   * **Example** (Request maximum-size pages)
   *
   * ```ts
   * import { PageOptions } from "@beep/github/Rest"
   *
   * PageOptions.all.perPage // => 100
   * ```
   *
   * @category constructors
   */
  static readonly all: PageOptions = PageOptions.make({ perPage: 100 })

  /**
   * Reads at most one page of `perPage` items.
   *
   * **Details**
   *
   * The shape a "is there any?" or "give me the newest few" read wants, where walking every page is waste.
   *
   * **Example** (Read only the newest few items)
   *
   * ```ts
   * import { PageOptions } from "@beep/github/Rest"
   *
   * PageOptions.first(5).maxPages // => 1
   * ```
   *
   * @category constructors
   */
  static first(perPage: number): PageOptions {
    return PageOptions.make({ perPage, maxPages: 1 })
  }
}

export declare namespace PageOptions {
  /**
   * {@link PageOptions} as it is encoded.
   *
   * @see {@link PageOptions} for the schema that checks the `perPage` and `maxPages` fields
   * @category models
   */
  export interface Encoded {
    readonly perPage?: number
    readonly maxPages?: number
  }
}

/**
 * A replacement for the global fetch.
 *
 * **Details**
 *
 * octokit's own documented hook, and the seam a test drives the real request path through: a client built with a
 * scripted fetch exercises classification, header capture, retry and pagination against canned HTTP responses. It is
 * a function, so it is service configuration and never wire data: the encoded side is the function itself.
 *
 * **Example** (Accept the global fetch)
 *
 * ```ts
 * import { FetchFunction } from "@beep/github/Rest"
 *
 * FetchFunction.is(globalThis.fetch) // => true
 * FetchFunction.is("https://api.github.com") // => false
 * ```
 *
 * @see {@link FetchFunction.Encoded} for the function supplied in place of the global fetch
 * @category models
 */
export const FetchFunction = S.declare((u: unknown): u is typeof globalThis.fetch => P.isFunction(u)).pipe(
  $I.annotate("FetchFunction", { description: "A replacement for the global fetch." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type FetchFunction = typeof FetchFunction.Type

export declare namespace FetchFunction {
  /**
   * The global fetch's own signature, which a replacement keeps.
   *
   * @category models
   */
  export type Global = typeof globalThis.fetch

  /**
   * {@link FetchFunction} as it is encoded: the function itself.
   *
   * @see {@link FetchFunction} for the predicate that checks whether the supplied value is a function
   * @category models
   */
  export interface Encoded extends Global {}
}

/**
 * The request settings every GitHub options record shares.
 *
 * **Details**
 *
 * An Enterprise root, a replacement fetch, a user agent suffix and the label of the rate-limit budget the requests
 * spend. Its fields are spread into the transport, client and app options, so the three describe each setting the
 * same way. Every field is optional, and none is ever wire data.
 *
 * **Example** (Read the shared field names)
 *
 * ```ts
 * import * as R from "effect/Record"
 *
 * import { RequestSettings } from "@beep/github/Rest"
 *
 * R.keys(RequestSettings.fields) // => ["baseUrl", "fetch", "userAgent", "budgetLabel"]
 * ```
 *
 * @see {@link RequestSettings.Encoded} for the `baseUrl`, `fetch`, `userAgent` and `budgetLabel` fields
 * @category models
 */
export class RequestSettings extends S.Opaque<RequestSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    baseUrl: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "A GitHub Enterprise API root, e.g. `https://github.acme.com/api/v3`." })
    ),
    /**
     * A replacement for the global `fetch`: octokit's own documented hook, and the seam a test drives the real request
     * path through.
     */
    fetch: S.optionalKey(FetchFunction).pipe(S.annotateKey({ description: "A replacement for the global fetch." })),
    userAgent: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Appended to octokit's own user agent." })),
    /**
     * An opaque, non-secret label naming whose rate-limit budget the requests spend. Carried verbatim on every
     * rate-limit observation; never parsed, composed or sent in a header, and never a token.
     */
    budgetLabel: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "An opaque, non-secret label naming whose rate-limit budget this client spends." })
    )
  }).pipe($I.annotate("RequestSettings", { description: "The request settings every GitHub options record shares." }))
) {}

export declare namespace RequestSettings {
  /**
   * {@link RequestSettings} as it is encoded: the plain settings an options record spreads.
   *
   * @see {@link RequestSettings} for the schema that checks the `baseUrl`, `fetch`, `userAgent` and `budgetLabel` fields
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly fetch?: FetchFunction.Encoded
    readonly userAgent?: string
    readonly budgetLabel?: string
  }
}
