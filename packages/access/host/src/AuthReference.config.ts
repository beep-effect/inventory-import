/**
 * Better Auth's own OpenAPI document, for the development API reference page: the `openAPI` plugin with its HTML page
 * closed (`disableDefaultReference`, so no script from a CDN is ever served), and its document's security corrected
 * to what Inventory accepts. Only a development build adds it (`signIn` in SignIn.route.ts, `apiReference`), where
 * the Scalar page at /api/v1/docs offers it as its "Authentication" source beside "Inventory API".
 *
 * The one thing not to break: the document names only the session cookie Better Auth really sets
 * (`authCookies.sessionToken`, with Inventory's prefix and, over https, `__Secure-`). Better Auth's generator
 * advertises a literal `apiKeyCookie` cookie and a bearer token on every route; no installed plugin reads either.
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
 *
 * @category constants
 */
export const authReferencePath = "/open-api/generate-schema"

/**
 * Where a page on this origin fetches Better Auth's document.
 *
 * @category constants
 */
export const authReferenceUrl = `/api/auth${authReferencePath}` as const

/**
 * The name of the one security scheme the document lists, the same name the Inventory API's document gives its
 * session cookie, so the reference page selects it for either source.
 *
 * @category constants
 */
export const sessionCookieScheme = "sessionCookie"

/** The document, or one of its objects, as JSON writes it: each read is narrowed where it is made. */
type Json = Record<string, unknown>

/** The object `node` holds under `key`; empty when there is none. */
const objectAt: {
  (key: string): (node: Json) => Json
  (node: Json, key: string): Json
} = dual(2, (node: Json, key: string): Json => {
  const child = node[key]
  return P.isObject(child) ? child : {}
})

/**
 * Better Auth's generated document with its security made true: the session cookie named `cookie` is the one
 * scheme, listed once for the whole document and as optional (sign-in itself needs no session), and no operation
 * keeps the bearer requirement the generator gives every route.
 *
 * **Example** (Drop the bearer requirement)
 *
 * ```ts
 * import { inventoryAuthDocument } from "./AuthReference.config.ts"
 *
 * const corrected = inventoryAuthDocument(
 *   { paths: { "/get-session": { get: { security: [{ bearerAuth: [] }] } } } },
 *   "inventory.session_token"
 * )
 * JSON.stringify(corrected).includes("bearerAuth")
 * // => false
 * ```
 *
 * @category rules
 */
export const inventoryAuthDocument: {
  (cookie: string): (document: Json) => Json
  (document: Json, cookie: string): Json
} = dual(2, (document: Json, cookie: string): Json => {
  const components = objectAt(document, "components")
  const paths = R.map(objectAt(document, "paths"), (item) =>
    P.isObject(item)
      ? R.map(item, (operation) => (P.isObject(operation) ? R.remove(operation, "security") : operation))
      : item
  )
  return {
    ...document,
    components: {
      ...components,
      securitySchemes: {
        [sessionCookieScheme]: {
          type: "apiKey",
          in: "cookie",
          name: cookie,
          description:
            "The session cookie Better Auth sets when you sign in (HttpOnly, SameSite=Lax). The browser sends it by " +
            "itself; nothing in a header or a payload can choose who a request acts as."
        }
      }
    },
    security: [{ [sessionCookieScheme]: [] }, {}],
    paths
  }
})

/** Rewrites the generated document's security as it leaves (`inventoryAuthDocument`). */
const trueSecurity = {
  id: "inventory-auth-reference",
  hooks: {
    after: [
      {
        matcher: (context: { readonly path?: string | undefined }) => context.path === authReferencePath,
        handler: createAuthMiddleware((context) => {
          const returned = context.context.returned
          const cookie = context.context.authCookies.sessionToken.name
          return hook(
            P.isObject(returned)
              ? // Typed as a Promise, though inside a hook Better Call hands back the value itself.
                Effect.promise(() => Promise.resolve(context.json(inventoryAuthDocument(returned, cookie))))
              : Effect.undefined
          )
        })
      }
    ]
  }
} satisfies BetterAuthPlugin

/** Better Auth's configuration with its plugins, as `withAuthReference` reads it. */
type WithPlugins = Pick<BetterAuthOptions, "plugins">

/**
 * Better Auth's configuration `rules` with its OpenAPI document served at `authReferenceUrl`, its security
 * corrected (`inventoryAuthDocument`) and Better Auth's own HTML reference at /api/auth/reference answering 404.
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
export const withAuthReference = <Rules extends WithPlugins>(rules: Rules): Rules => {
  const added: Array<BetterAuthPlugin> = [openAPI({ disableDefaultReference: true }), trueSecurity]
  return {
    ...rules,
    plugins: O.match(O.fromNullishOr(rules.plugins), {
      onNone: () => added,
      onSome: (plugins) => [...plugins, ...added]
    })
  }
}
