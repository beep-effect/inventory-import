/**
 * Cross-site writes. A browser sends a request to this API whichever page asked for it; without a check, a page on
 * another site could make a visitor's browser write here as them, since the session cookie travels with it.
 *
 * **Details**
 *
 * The one thing not to break: a write is taken only when the browser says it comes from this app's own pages. Do not
 * add "same-site" to the list (a sibling subdomain is another origin), and do not move the check after identity.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as HttpApiMiddleware from "effect/http-api/HttpApiMiddleware"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CrossSiteRequest } from "./AccessError.errors.ts"
import { $I } from "./internal/identity.ts"

// literal-case: HTTP method names
const ReadMethod = LiteralKit(["GET", "HEAD", "OPTIONS"]).pipe(
  $I.annotate("ReadMethod", { description: "Uppercase request methods allowed for reads" })
)
// literal-case: Sec-Fetch-Site header values.
const OwnFetchSite = LiteralKit(["same-origin", "none"]).pipe(
  $I.annotate("OwnFetchSite", { description: "Sec-Fetch-Site values that allow a write" })
)
// literal-case: Sec-Fetch-Site header values.
const FetchSite = LiteralKit(["same-origin", "same-site", "cross-site", "none"]).pipe(
  $I.annotate("FetchSite", { description: "The Sec-Fetch-Site values a browser sends (Fetch Metadata)" })
)
// literal-case: serialized opaque Origin header.
const OpaqueOrigin = LiteralKit(["null"]).pipe(
  $I.annotate("OpaqueOrigin", {
    description: "The Origin a browser sends for an opaque origin: a sandboxed frame, or a redirect across sites"
  })
)
/** An http or https origin exactly as a browser writes it: no credentials, path, query or fragment. */
const isWebOrigin = (raw: string): boolean =>
  O.exists(
    S.decodeOption(S.URLFromString)(raw),
    (url) => (url.protocol === "http:" || url.protocol === "https:") && url.origin === raw
  )
const WebOrigin = S.String.check(
  // A scheme, a host of at most 253 characters and a port: anything longer is not a browser's Origin.
  S.isMaxLength(300),
  S.makeFilter(isWebOrigin, { description: "An http or https origin with no credentials, path, query or fragment" })
).pipe($I.annotate("WebOrigin", { description: "An Origin header as a browser writes it for a web page" }))
const SaidOrigin = S.Union([OpaqueOrigin, WebOrigin]).pipe(
  $I.annotate("SaidOrigin", { description: "An Origin header a browser could have sent" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
/** What a log writes in place of a header no browser would send: the sender wrote it, so it is never copied. */
const unreadable = "unreadable"
const Method = S.String.pipe(
  S.decodeTo(S.String.check(S.isUppercased()), SchemaTransformation.toUpperCase()),
  $I.annotate("Method", { description: "The request method compared without case" })
)
const Origin = S.String.pipe(
  S.decodeTo(S.String.check(S.isLowercased()), SchemaTransformation.toLowerCase()),
  $I.annotate("Origin", { description: "An origin compared without case, as before" })
)
class ComparedSource extends S.Opaque<ComparedSource, { readonly brand: unique symbol }>()(
  S.Struct({
    method: Method.pipe(S.annotateKey({ description: "The request method, uppercased for the read-method check" })),
    fetchSite: S.Option(S.String).pipe(
      S.annotateKey({ description: "The Sec-Fetch-Site header as received, compared to exact browser values" })
    ),
    origin: S.Option(Origin).pipe(
      S.annotateKey({ description: "The Origin header, lowercased for comparison with the app's origins" })
    ),
    own: S.Array(Origin.pipe(S.annotateKey({ description: "One configured origin used for comparison" }))).pipe(
      S.annotateKey({ description: "The app's configured origins, lowercased for comparison with the Origin header" })
    )
  }).pipe(
    $I.annotate("ComparedSource", {
      description: "Only the request fields used for the same-origin decision, canonicalized for comparison"
    })
  )
) {
  static readonly decodeOption = S.decodeOption(this)
}

/**
 * What the cross-site rule reads from one request
 *
 * **Example** (A write from another site)
 *
 * ```ts
 * import { RequestSource } from "@inventory/kernel/SameOrigin"
 * import * as O from "effect/Option"
 *
 * RequestSource.allows(
 *   RequestSource.make({ method: "POST", fetchSite: O.some("cross-site"), origin: O.none(), own: [] })
 * ) // false
 * ```
 *
 * @see {@link RequestSource.Encoded} for fields such as `method` and `fetchSite`
 * @category models
 */
export class RequestSource extends S.Opaque<RequestSource, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.String.check(S.isMinLength(1), S.isMaxLength(16)).pipe(
      S.annotateKey({ description: "The request's method, in any case" })
    ),
    fetchSite: S.String.pipe(
      S.annotateKey({
        description: "Sec-Fetch-Site: the browser's own statement of where the request came from. A page cannot set it."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    origin: S.String.pipe(
      S.annotateKey({ description: "Origin: the address of the page that made the request" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    own: S.Array(S.String.pipe(S.annotateKey({ description: "One of the app's own origins" }))).pipe(
      S.annotateKey({ description: "The app's own origins: the address this request was sent to" })
    )
  }).pipe($I.annotate("RequestSource", { description: "What the cross-site rule reads from one request" }))
) {
  /**
   * Whether a request may act. Reading is always allowed: a page on another site cannot see the answer, because no
   * cross-origin access is granted anywhere. A write is allowed when the browser says it comes from this app
   * (`Sec-Fetch-Site: same-origin`, or `none` for a request the person made themselves), or, from a browser too old
   * to say, when `Origin` is one of the app's own. A request with neither header is not from a browser page (a
   * script, a test, curl): it has no visitor's browser to borrow, so the rule does not apply to it.
   */
  static readonly allows = (source: Pick<RequestSource, "method" | "fetchSite" | "origin" | "own">): boolean =>
    // A source that somehow fails to decode is refused: O.exists returns false for None.
    O.exists(ComparedSource.decodeOption(source), (compared) => {
      if (ReadMethod.is(compared.method)) return true
      return compared.fetchSite.pipe(
        O.map(OwnFetchSite.is),
        O.orElse(() => O.map(compared.origin, (origin) => A.contains(compared.own, origin))),
        O.match({ onNone: () => true, onSome: identity })
      )
    })

  /**
   * Where the browser said a refused request came from, as the annotations of its warning. A header a browser could
   * have sent is written as it came (an http or https origin, `null`, a Fetch Metadata value); any other value is
   * written as "unreadable", since whoever sent the request wrote it: a forged Origin with a path or credentials, or a
   * Sec-Fetch-Site no browser sends, never reaches the log as written. A header the request did not carry is left out.
   */
  static readonly said = (
    source: Pick<RequestSource, "fetchSite" | "origin">
  ): { readonly "http.origin"?: string; readonly "http.sec_fetch_site"?: string } =>
    R.getSomes({
      "http.origin": O.map(source.origin, (raw) => (SaidOrigin.is(raw) ? raw : unreadable)),
      "http.sec_fetch_site": O.map(source.fetchSite, (raw) => (FetchSite.is(raw) ? raw : unreadable))
    })

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace RequestSource {
  /**
   * The request's method and origin headers before the cross-site check reads them.
   *
   * @see {@link RequestSource} for the schema that checks fields such as `method` and `fetchSite`
   * @category models
   */
  export interface Encoded {
    readonly method: string
    readonly fetchSite?: string
    readonly origin?: string
    readonly own: ReadonlyArray<string>
  }
}

/**
 * Takes a write only when the browser says it came from this app's own pages; refuses it with `CrossSiteRequest`
 * (403) before identity is read. Applied to the whole API.
 *
 * @category services
 */
export class SameOrigin extends HttpApiMiddleware.Service<SameOrigin>()($I.id("SameOrigin"), {
  error: CrossSiteRequest
}) {}
