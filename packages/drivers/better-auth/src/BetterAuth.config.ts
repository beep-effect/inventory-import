/**
 * What the driver needs from the host's settings: the secret, the public address, and whether this is a production
 * build. The host reads them through its own settings door and passes the value in.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"
import { minimumSecretLength } from "./internal/signingSecret.ts"

/**
 * Whether a URL is nothing but an origin on the web: http or https, no account, path, query or fragment. The whole
 * address is held to its origin, not each part checked: `https://app.example?` and `https://app.example#` have an
 * empty `search` and `hash`, yet their `href` keeps the `?` or `#`.
 */
const isWebOrigin = (url: URL): boolean =>
  (url.protocol === "http:" || url.protocol === "https:") && url.href === `${url.origin}/`

/**
 * The address people open the app at, as an http(s) origin
 *
 * **Details**
 *
 * The address people open the app at, as an origin on the web (`https://app.example.com`). Better Auth trusts this
 * origin alone and makes cookies Secure exactly when it is `https:`, so anything past the origin would be dropped
 * without a word, and a `file:` or `data:` address has no origin at all ("null"): both are refused.
 *
 * A deployed stage's address is the Worker's (`BETTER_AUTH_URL`, from the stack's `Cloudflare.Worker.URL`), which
 * Alchemy writes as a bare origin: `https://` and the first custom domain, or `https://<name>.<subdomain>.workers.dev`,
 * with no path and no trailing slash. This schema reads it as it is.
 *
 * @see {@link PublicUrl.Encoded} for the `URL` input
 * @category models
 */
export const PublicUrl = S.URL.check(
  S.makeFilter(isWebOrigin, {
    title: "An http or https origin",
    description: "An http or https address with no account, path, query or fragment, such as https://app.example.com",
    expected: "an http or https origin, such as https://app.example.com"
  })
).pipe($I.annotate("PublicUrl", { description: "The address people open the app at, as an http(s) origin" }))

export type PublicUrl = typeof PublicUrl.Type

export declare namespace PublicUrl {
  /**
   * An HTTP or HTTPS origin represented by a URL value.
   *
   * @see {@link PublicUrl} for the schema that checks the `URL` input
   * @category models
   */
  export type Encoded = URL
}

/**
 * The settings Better Auth is built from
 *
 * @see {@link BetterAuthSettings.Encoded} for fields such as `secret` and `publicUrl`
 * @category models
 */
export class BetterAuthSettings extends S.Opaque<BetterAuthSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    secret: S.Redacted(S.String).pipe(
      S.annotateKey({
        description: `BETTER_AUTH_SECRET: signs the session cookies; at least ${minimumSecretLength} characters`
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    publicUrl: PublicUrl.pipe(
      S.annotateKey({
        description: "BETTER_AUTH_URL: the address people open the app at. None: each request's origin"
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    production: S.Boolean.pipe(
      S.annotateKey({ description: "A production build: a missing or short secret stops the service" })
    )
  }).pipe($I.annotate("BetterAuthSettings", { description: "The settings Better Auth is built from" }))
) {}

export declare namespace BetterAuthSettings {
  /**
   * The host's deployment mode, optional signing secret and optional public origin.
   *
   * @see {@link BetterAuthSettings} for the schema that checks fields such as `secret` and `publicUrl`
   * @category models
   */
  export interface Encoded {
    readonly secret?: Redacted.Redacted<string>
    readonly publicUrl?: PublicUrl.Encoded
    readonly production: boolean
  }
}
