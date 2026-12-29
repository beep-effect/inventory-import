/**
 * Sets the Worker's API response headers and checks redirect targets.
 * The one thing a reader must not break: keep the API's content policy closed, with a separate policy for its docs.
 *
 * **Details**
 *
 * Static hosting applies the same cross-origin policies to files served outside the Worker.
 *
 * - An API response is data, never a document, so its content security policy allows nothing at all.
 * - CORS: no response carries `Access-Control-Allow-Origin`, so a page on another origin cannot read any answer.
 *   Adding a CORS layer here would widen access to the API.
 * - `Cache-Control: no-store`: answers are per person and per organization, and nothing shared may keep them.
 * - Cross-origin isolation: COOP same-origin, COEP require-corp and CORP same-origin, so no other origin can embed,
 *   open or read these responses.
 * - HSTS is sent everywhere; browsers ignore it on http://localhost, so it only binds a deployed copy.
 * - SRI: every script is served from this origin under `script-src 'self'`, so integrity attributes would add nothing
 *   a same-origin attacker could not also rewrite. A script from another origin would need one, and the policy
 *   refuses such scripts anyway.
 * - Redirects: the API answers none. A route that must send a person back somewhere takes the target through
 *   `SafeRedirectPath.decodeOption`, so it can only be a path on this site. Cloudflare redirects HTTP to HTTPS on a
 *   deployed copy using "Always Use HTTPS".
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Base64 from "effect/encoding/Base64"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Invariant } from "@inventory/kernel/Invariant"

import { docsPath } from "../api/v1/Api.contract.ts"
import { $I } from "../internal/identity.ts"
import { secure } from "./ApiResponse.rules.ts"

/**
 * The content security policy of the API reference page (development only). Scalar's page is one HTML document with
 * two inline scripts (Scalar itself and the call that boots it with this API's OpenAPI document) and the styles
 * Scalar injects. The policy allows exactly those two scripts by their SHA-256 hashes, its own styles, and requests
 * back to this origin for "Try it"; nothing else, and no other route gets it.
 *
 * One version, one page: `withSecurityHeaders` gives this policy to `docsPath` only. A second version of the API
 * with its own reference page (`/api/v2/docs`) must be added there, or that page is served under the API's
 * `default-src 'none'`, loads nothing and stays blank.
 */
const docsPolicy = (scriptHashes: ReadonlyArray<string>) =>
  A.join(
    [
      "default-src 'none'",
      `script-src ${A.join(
        A.map(scriptHashes, (hash) => `'sha256-${hash}'`),
        " "
      )}`,
      "style-src 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'"
    ],
    "; "
  )

/** Only the exercise's HTML shell needs its own assets. Data, errors and other pages keep the API policy. */
const isPurchasingPage = ({ request, response }: { readonly request: Request; readonly response: Response }) =>
  request.method === "GET" &&
  new URL(request.url).pathname === "/purchasing/" &&
  response.status === 200 &&
  O.exists(O.fromNullishOr(response.headers.get("content-type")), Str.startsWith("text/html"))

const purchasingPolicy = A.join(
  [
    "default-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "connect-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:"
  ],
  "; "
)

/** What the offline rehearsal answers about one person's prepared browser. No cache may keep it, a private one included. */
const isPrivateRead = (path: string) =>
  path === "/api/auth/offline-import" || Str.startsWith("/api/inventory-comparison/")(path)

const encoder = new TextEncoder()

/** A script's SHA-256 hash in base64, as a content security policy names it. */
const sha256Base64 = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const bytes = yield* digest.digest(Digest.sha256, encoder.encode(text))
  return Base64.encode(bytes)
})

const inlineScripts = /<script>([\s\S]*?)<\/script>/g

/**
 * The API reference page could not be read to hash its scripts: its body failed as it was read.
 *
 * @see {@link UnreadablePage.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class UnreadablePage extends S.TaggedError<UnreadablePage, { readonly brand: unique symbol }>(
  $I.id("UnreadablePage")
)(
  "UnreadablePage",
  // Server-side only: logged, never in a response, so its stack is kept.
  { cause: S.Defect({ includeStack: true }) },
  { description: "The API reference page could not be read to hash its scripts: its body failed as it was read." }
) {}

export declare namespace UnreadablePage {
  /**
   * The encoded form of `UnreadablePage`.
   *
   * @see {@link UnreadablePage} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnreadablePage"
    readonly cause: S.Json
  }
}

/**
 * The API response with the headers above set, replacing any the handler chose. The API reference page, which only a
 * development build serves, gets its own content security policy instead of the API's, from the hashes of its inline
 * scripts (`Digest`). Data-first (`withSecurityHeaders(response, request)`) or piped
 * (`Effect.flatMap(withSecurityHeaders(request))`).
 *
 * @category programs
 */
export const withSecurityHeaders: {
  /**
   * Data-last: choose the request before securing its response.
   *
   * **Example** (Preventing shared caching of a private response)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Digest from "effect/crypto/Digest"
   * import { withSecurityHeaders } from "./Security.rules.ts"
   *
   * const request = new Request("https://example.org/api/items")
   * const response = await Effect.runPromise(
   *   withSecurityHeaders(request)(new Response("private")).pipe(Effect.provide(Digest.layerWebCrypto))
   * )
   * response.headers.get("Cache-Control")
   * // => "no-store"
   * ```
   */
  (request: Request): (response: Response) => Effect.Effect<Response, UnreadablePage, Digest.Digest>
  /**
   * Data-first: secure the supplied response for its request.
   *
   * **Example** (Keeping other origins from framing an API answer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Digest from "effect/crypto/Digest"
   * import { withSecurityHeaders } from "./Security.rules.ts"
   *
   * const request = new Request("https://example.org/api/items")
   * const response = await Effect.runPromise(
   *   withSecurityHeaders(new Response("private"), request).pipe(Effect.provide(Digest.layerWebCrypto))
   * )
   * response.headers.get("X-Frame-Options")
   * // => "DENY"
   * ```
   */
  (response: Response, request: Request): Effect.Effect<Response, UnreadablePage, Digest.Digest>
} = dual(
  2,
  Effect.fnUntraced(function* (
    response: Response,
    request: Request
  ): Effect.fn.Return<Response, UnreadablePage, Digest.Digest> {
    const secured = secure(new Response(response.body, response))
    if (import.meta.env.MODE === "offline-rehearsal" && isPrivateRead(new URL(request.url).pathname)) {
      secured.headers.set("Cache-Control", "private, no-store")
      return secured
    }
    if (isPurchasingPage({ request, response })) {
      secured.headers.set("Content-Security-Policy", purchasingPolicy)
      return secured
    }
    if (!import.meta.env.DEV || new URL(request.url).pathname !== docsPath || response.status !== 200) return secured
    const html = yield* Effect.tryPromise({
      try: () => secured.text(),
      catch: (cause) => UnreadablePage.make({ cause })
    })
    const hashes = yield* Effect.forEach(
      A.fromIterable(Str.matchAll(inlineScripts)(html)),
      (match) =>
        O.match(A.get(match, 1), {
          onNone: () =>
            Effect.die(Invariant.make({ message: "A matched inline script must have its content capture" })),
          onSome: sha256Base64
        }),
      { concurrency: "unbounded" }
    )
    const page = new Response(html, secured)
    page.headers.set("Content-Security-Policy", docsPolicy(hashes))
    return page
  })
)

/** The address a path is read against: a path that resolves anywhere else names another site. */
const redirectBase = "https://this.invalid"

/**
 * A return target that resolves to a path on this site.
 *
 * **Details**
 *
 * A `return to` or `next` value read as a path on this site: it starts with one "/" (not "//" or "/\\", which a
 * browser reads as another site), and it resolves on this site's own address, kept as its path, query and fragment.
 *
 * **Example** (Returning to an import on the same site)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { SafeRedirectPath } from "./Security.rules.ts"
 *
 * O.getOrNull(SafeRedirectPath.decodeOption("/imports/42?tab=review"))
 * // => "/imports/42?tab=review"
 * O.isNone(SafeRedirectPath.decodeOption("https://elsewhere.example/"))
 * // => true
 * O.isNone(SafeRedirectPath.decodeOption("//elsewhere.example/"))
 * // => true
 * ```
 *
 * @see {@link SafeRedirectPath.Encoded} for the return path before the same-site check
 * @category models
 */
export const SafeRedirectPath = S.String.check(
  S.makeFilter(
    (target: string) => Str.startsWith("/")(target) && !Str.startsWith("//")(target) && !Str.startsWith("/\\")(target),
    { expected: "a path that starts with one slash" }
  )
).pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transformEffect((target: string) =>
      O.liftThrowable(() => new URL(target, redirectBase))().pipe(
        O.filter((url) => url.origin === redirectBase && !Str.startsWith("//")(url.pathname)),
        O.match({
          onNone: () => Effect.fail(new SchemaIssue.InvalidValue({ message: "Not a path on this site" }, target)),
          onSome: (url) => Effect.succeed(`${url.pathname}${url.search}${url.hash}`)
        })
      )
    ),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("SafeRedirectPath", { description: "A return target that resolves to a path on this site." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

export type SafeRedirectPath = typeof SafeRedirectPath.Type

export declare namespace SafeRedirectPath {
  /**
   * The text it is read from.
   *
   * @see {@link SafeRedirectPath} for the schema that checks whether a redirect stays on this site
   * @category models
   */
  export type Encoded = string
}
