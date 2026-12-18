/**
 * Better Auth's OpenAPI document for the Authentication source in the development API reference.
 *
 * **Details**
 *
 * The document describes the session cookie set by the configured Worker. The bundled Scalar viewer serves
 * the reference page and the plugin's separate HTML viewer is disabled.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type { BetterAuthOptions, BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware } from "better-auth/api"
import { openAPI } from "better-auth/plugins/open-api"

import { hook } from "@beep/better-auth/Hooks"

/**
 * Where Better Auth serves its document, relative to its base path (`/api/auth`).
 * {@link authReferenceUrl} gives the full path on this origin.
 *
 * @category constants
 */
export const authReferencePath = "/open-api/generate-schema"

/**
 * With {@link withAuthReference} enabled, pages on this origin fetch Better Auth's document at
 * {@link authReferencePath} under the `/api/auth` base path.
 *
 * @category constants
 */
export const authReferenceUrl = `/api/auth${authReferencePath}` as const

/**
 * The name of the one security scheme that {@link inventoryAuthDocument} lists, the same name the
 * Inventory API's document gives its session cookie, so the reference page selects it for either source.
 *
 * @category constants
 */
export const sessionCookieScheme = "sessionCookie"

/** The document, or one of its objects, as JSON writes it: each read is narrowed where it is made. */
type Json = Record<string, unknown>

const asObject = (value: unknown): Json => (P.isObject(value) ? value : {})

/**
 * Better Auth's generated document with its security made true: the session cookie named `cookie`
 * ({@link sessionCookieScheme}) is the one scheme, listed once for the whole document and as optional (sign-in
 * itself needs no session), and no operation keeps the bearer requirement the generator gives every route.
 *
 * @category converting
 */
export const inventoryAuthDocument: {
  /**
   * Data-last. Supply the session cookie name before the generated document.
   *
   * **Example** (Describe an empty document)
   *
   * ```ts
   * import { inventoryAuthDocument } from "./AuthReference.config.ts"
   *
   * inventoryAuthDocument("inventory.session_token")({})["paths"]
   * // => {}
   * ```
   */
  (cookie: string): (document: Json) => Json
  /**
   * Data-first. Supply the generated document and its session cookie name together.
   *
   * **Example** (Remove a generated bearer requirement)
   *
   * ```ts
   * import { inventoryAuthDocument } from "./AuthReference.config.ts"
   *
   * const paths = { "/get-session": { get: { security: [{ bearerAuth: [] }] } } }
   * inventoryAuthDocument({ paths }, "inventory.session_token")["paths"]
   * // => { "/get-session": { get: {} } }
   * ```
   */
  (document: Json, cookie: string): Json
} = dual(2, (document: Json, cookie: string): Json => {
  const components = asObject(document["components"])
  const paths = R.map(asObject(document["paths"]), (item) =>
    P.isObject(item)
      ? R.map(item, (operation) => (P.isObject(operation) ? R.remove(operation, "security") : operation))
      : item
  )
  return {
    ...document,
    components: {
      ...components,
      securitySchemes: R.singleton(sessionCookieScheme, {
        type: "apiKey",
        in: "cookie",
        name: cookie,
        description:
          "The session cookie Better Auth sets when you sign in (HttpOnly, SameSite=Lax). The browser sends it by " +
          "itself; nothing in a header or a payload can choose who a request acts as."
      })
    },
    security: [R.singleton(sessionCookieScheme, []), {}],
    paths
  }
})

/** Rewrites the generated document's security as it leaves ({@link inventoryAuthDocument}). */
const trueSecurity = (): BetterAuthPlugin => ({
  id: "inventory-auth-reference",
  hooks: {
    after: [
      {
        matcher: (context: { readonly path?: string | undefined }) => context.path === authReferencePath,
        handler: createAuthMiddleware((context) => {
          const returned = context.context.returned
          const cookie = context.context.authCookies.sessionToken.name
          return hook(Effect.sync(() => (P.isObject(returned) ? inventoryAuthDocument(returned, cookie) : undefined)))
        })
      }
    ]
  }
})

/** Better Auth's configuration with its plugins, as {@link withAuthReference} reads it. */
type WithPlugins = Pick<BetterAuthOptions, "plugins">

/**
 * Better Auth's configuration `rules` with its OpenAPI document served at {@link authReferenceUrl}, its security
 * corrected ({@link inventoryAuthDocument}) and Better Auth's own HTML reference at /api/auth/reference answering
 * 404.
 *
 * **Example** (Serve the document)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { withAuthReference } from "./AuthReference.config.ts"
 *
 * const configured = withAuthReference({ plugins: [] })
 * A.map(configured.plugins, (plugin) => plugin.id)
 * // => ["open-api", "inventory-auth-reference"]
 * ```
 *
 * @category constructors
 */
export const withAuthReference = <Rules extends WithPlugins>(
  rules: Rules
): Omit<Rules, "plugins"> & { readonly plugins: NonNullable<BetterAuthOptions["plugins"]> } => {
  const added: Array<BetterAuthPlugin> = [openAPI({ disableDefaultReference: true }), trueSecurity()]
  return {
    ...rules,
    plugins: O.match(O.fromNullishOr(rules.plugins), {
      onNone: () => added,
      onSome: (plugins) => [...plugins, ...added]
    })
  }
}
