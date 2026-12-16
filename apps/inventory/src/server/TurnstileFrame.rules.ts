/**
 * Serve the trial's managed Turnstile widget in a document with its own script and frame policy.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { secure } from "./ApiResponse.rules.ts"

/**
 * Serve a same-origin frame with the public key bound to the website. The parent reads Turnstile's response field
 * when submitting an authentication request. No response or credential goes in the frame URL.
 *
 * @category constructors
 */
export const turnstileFrame: {
  /**
   * Data-last form for serving a request with the configured site key.
   *
   * **Example** (Serving a configured verification frame)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { turnstileFrame } from "./TurnstileFrame.rules.ts"
   *
   * pipe(new Request("https://inventory.example.test"), turnstileFrame("public-key")).status
   * // => 200
   * ```
   */
  (sitekey: string | undefined): (request: Request) => Response
  /**
   * Data-first form for checking the request against the site's binding.
   *
   * **Example** (A site without a widget)
   *
   * ```ts
   * import { turnstileFrame } from "./TurnstileFrame.rules.ts"
   *
   * turnstileFrame(new Request("https://inventory.example.test"), undefined).status
   * // => 404
   * ```
   */
  (request: Request, sitekey: string | undefined): Response
} = dual(2, (request: Request, sitekey: string | undefined): Response => {
  if (P.isUndefined(sitekey) || !/^[A-Za-z0-9_-]+$/.test(sitekey)) return secure(new Response(null, { status: 404 }))
  if (request.method !== "GET") return secure(new Response(null, { status: 405, headers: R.singleton("allow", "GET") }))
  const page = secure(
    new Response(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sign-in verification</title>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" crossorigin="anonymous" async defer></script>
</head><body><div class="cf-turnstile" data-sitekey="${sitekey}" data-action="inventory_auth" data-size="flexible"></div></body></html>`,
      { headers: R.singleton("content-type", "text/html; charset=utf-8") }
    )
  )
  page.headers.set("X-Frame-Options", "SAMEORIGIN")
  page.headers.set(
    "Content-Security-Policy",
    "default-src 'none'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
  )
  return page
})
