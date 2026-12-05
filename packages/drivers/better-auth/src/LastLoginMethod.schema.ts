/**
 * How a person last signed in, as Better Auth's Last Login Method plugin names it, and the browser-readable cookie
 * that carries it. The server writes the cookie when a sign-in opens a session; the browser client reads it back.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A way of signing in, by the name Better Auth's Last Login Method plugin gives it: `email` for an email and password
 * (sign-in or sign-up), `email-otp` for an emailed code
 *
 * **Details**
 *
 * The names are the plugin's own (`defaultResolveMethod` at v1.7.29). A method added later (a passkey, Google) joins
 * this list under the plugin's name for it; a name not listed decodes to none, so a cookie written by a method the
 * page does not offer marks nothing.
 *
 * @category models
 */
// literal-case: Better Auth's names for its sign-in methods
export const LoginMethod = LiteralKit(["email", "email-otp"]).pipe(
  $I.annotate("LoginMethod", {
    description: "A way of signing in, by the name Better Auth's Last Login Method plugin gives it"
  })
)

/**
 * Runtime type of {@link LoginMethod}.
 *
 * @category models
 */
export type LoginMethod = typeof LoginMethod.Type

/** The encoded value of `LoginMethod`, written out. */
export declare namespace LoginMethod {
  export type Encoded = "email" | "email-otp"
}

/**
 * The cookie that carries the last sign-in method: under the app's cookie prefix (`inventory`, the session cookie's),
 * readable by the page, never `HttpOnly`. It holds a method's name only, never who signed in.
 *
 * **Details**
 *
 * The server's plugin and the browser's client are both given this name; Better Auth's own default
 * (`better-auth.last_used_login_method`) ignores the cookie prefix.
 *
 * @category constants
 */
export const lastLoginMethodCookie = "inventory.last_login_method"
