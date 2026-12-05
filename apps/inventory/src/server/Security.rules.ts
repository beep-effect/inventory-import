/**
 * Sets the Worker's API response headers and checks redirect targets.
 * The one thing a reader must not break: keep the API's content policy closed, with a separate policy for its docs.
 *
 * Static files get their headers from public/_headers, with the same cross-origin policies.
 *
 * - An API response is data, never a document, so its content security policy allows nothing at all.
 * - CORS: no response carries `Access-Control-Allow-Origin`, so a page on another origin cannot read any answer.
 *   Nothing here adds one; adding a CORS layer would only widen access (test/server/Security.test.ts holds this).
 * - `Cache-Control: no-store`: answers are per person and per organization, and nothing shared may keep them.
 * - Cross-origin isolation: COOP same-origin, COEP require-corp and CORP same-origin, so no other origin can embed,
 *   open or read these responses.
 * - HSTS is sent everywhere; browsers ignore it on http://localhost, so it only binds a deployed copy.
 * - SRI: every script is served from this origin under `script-src 'self'`, so integrity attributes would add nothing
 *   a same-origin attacker could not also rewrite. A script from another origin would need one, and the policy
 *   refuses such scripts anyway.
 * - Redirects: the API answers none. A route that must send a person back somewhere takes the target through
 *   `safeRedirectPath`, so it can only be a path on this site. Plain HTTP to HTTPS is the platform's job on a
 *   deployed copy (Cloudflare's "Always Use HTTPS"), not the Worker's.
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

import { Invariant } from "@inventory/kernel/Invariant"

import { docsPath } from "../api/v1/Api.contract.ts"
import { $I } from "../internal/identity.ts"

const headers: ReadonlyArray<readonly [string, string]> = [
  ["Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"],
  ["Strict-Transport-Security", "max-age=63072000; includeSubDomains"],
  ["X-Content-Type-Options", "nosniff"],
  ["X-Frame-Options", "DENY"],
  ["Referrer-Policy", "no-referrer"],
  ["Cross-Origin-Resource-Policy", "same-origin"],
  ["Cross-Origin-Opener-Policy", "same-origin"],
  ["Cross-Origin-Embedder-Policy", "require-corp"],
  ["Cache-Control", "no-store"]
]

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
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnreadablePage"
    readonly cause: S.Json
  }
}

/** `response` with the headers above set on it, replacing any it had: a fresh response, made by the caller. */
const secure = (response: Response): Response => {
  A.forEach(headers, ([name, value]) => response.headers.set(name, value))
  return response
}

/**
 * The API response with the headers above set, replacing any the handler chose. The API reference page, which only a
 * development build serves, gets its own content security policy instead of the API's, from the hashes of its inline
 * scripts (`Digest`). Data-first (`withSecurityHeaders(response, request)`) or piped
 * (`Effect.flatMap(withSecurityHeaders(request))`).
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

/**
 * The answer when a response could not be given its headers: a bare 500 that carries them, so nothing leaves the
 * Worker without the API's policies.
 */
export const unsecuredAnswer = (): Response => secure(new Response(null, { status: 500 }))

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
      O.match(
        O.filter(O.liftThrowable(() => new URL(target, redirectBase))(), (url) => url.origin === redirectBase),
        {
          onNone: () => Effect.fail(new SchemaIssue.InvalidValue({ message: "Not a path on this site" }, target)),
          onSome: (url) => Effect.succeed(`${url.pathname}${url.search}${url.hash}`)
        }
      )
    ),
    encode: SchemaGetter.passthrough()
  }),
  $I.annotate("SafeRedirectPath", { description: "A return target that resolves to a path on this site." })
)

/** The path {@link SafeRedirectPath} keeps. */
export type SafeRedirectPath = typeof SafeRedirectPath.Type

export declare namespace SafeRedirectPath {
  /**
   * The text it is read from.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A place to send a person back to, if it is a path on this site; otherwise none. Use it for any `return to` or
 * `next` value before redirecting, so a link cannot send people to another site (an open redirect).
 *
 * **Example** (Returning to an import on the same site)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { safeRedirectPath } from "./Security.rules.ts"
 *
 * O.getOrNull(safeRedirectPath("/imports/42?tab=review"))
 * // => "/imports/42?tab=review"
 * O.isNone(safeRedirectPath("https://elsewhere.example/"))
 * // => true
 * O.isNone(safeRedirectPath("//elsewhere.example/"))
 * // => true
 * ```
 */
export const safeRedirectPath = (target: string): O.Option<string> => S.decodeOption(SafeRedirectPath)(target)
