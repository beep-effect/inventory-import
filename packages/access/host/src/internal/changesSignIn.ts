/**
 * Sign-in settings reserved for the account holder during support.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { HookEndpointContext } from "@better-auth/core"

/**
 * The endpoint path and headers that {@link changesSignIn} uses to identify sign-in changes.
 *
 * @category models
 */
export type SignInRequest = Pick<HookEndpointContext, "path" | "headers">

/**
 * Whether the person is using an email code to set up an authenticator.
 *
 * @category predicates
 */
export const enrollmentRequested = (ctx: SignInRequest) => ctx.headers?.get("x-inventory-authenticator") === "enroll"

const accountChanges = [
  "/change-password",
  "/set-password",
  "/request-password-reset",
  "/reset-password",
  "/forget-password/email-otp",
  "/change-email",
  "/send-verification-email",
  "/verify-email",
  "/delete-user",
  "/delete-user/callback",
  "/link-social",
  "/unlink-account",
  "/browser-handoff/start",
  "/browser-accounts/remember"
]

// New operations in a credential plugin need an explicit exception to run during support.
const credentialRoutes = ["/passkey/", "/two-factor/", "/username/", "/email-otp/", "/authenticator/"]
const readsAndSignIn = [
  "/passkey/list-user-passkeys",
  "/passkey/generate-authenticate-options",
  "/passkey/verify-authentication",
  "/username/current",
  "/authenticator/settings"
]

/**
 * Whether the request changes a sign-in method that only the account holder may manage.
 *
 * **Details**
 *
 * The support guard uses {@link enrollmentRequested} to distinguish authenticator setup
 * from ordinary sign-in on the shared email-code endpoint.
 *
 * @category predicates
 */
export const changesSignIn = (request: SignInRequest): boolean => {
  const { path } = request
  if (path === "/sign-in/email-otp") return enrollmentRequested(request)
  return (
    P.isString(path) &&
    (A.contains(accountChanges, path) ||
      (A.some(credentialRoutes, (prefix) => Str.startsWith(prefix)(path)) && !A.contains(readsAndSignIn, path)))
  )
}
