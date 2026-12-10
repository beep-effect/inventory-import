/**
 * An in-memory Better Auth server and a browser client whose fetch goes through its real handler.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Cookies from "effect/http/Cookies"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"
import { organization } from "better-auth/plugins/organization"

import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { makeBetterAuthClient } from "@beep/better-auth/Client"

import { makeBrowserClient } from "../../src/internal/browserClient.ts"

export const origin = "http://localhost"

/** Fresh options and storage for each server. */
export const authServerOptions = () => ({
  baseURL: origin,
  secret: "a-test-secret-long-enough-for-better-auth",
  database: memoryAdapter({ user: [], session: [], account: [], verification: [], member: [], organization: [] }),
  emailAndPassword: { enabled: true, minPasswordLength: 12 },
  rateLimit: { enabled: false },
  logger: { disabled: true },
  plugins: [organization()]
})

/** Fresh options without database or secret, for `BetterAuth.layer` over an injected Database Layer. */
export const authLayerOptions = () => Struct.omit(authServerOptions(), ["database", "secret"])

export const authServer = () => betterAuth(authServerOptions())

export const browser = (server: ReturnType<typeof authServer>) => {
  let cookies = Cookies.empty
  const headers = () => new Headers({ cookie: Cookies.toCookieHeader(cookies) })
  const sdk = makeBrowserClient({
    baseURL: origin,
    fetchOptions: {
      customFetchImpl: (input, init) => {
        const request = new Request(input, init)
        const cookie = Cookies.toCookieHeader(cookies)
        if (Str.isNonEmpty(cookie)) request.headers.set("cookie", cookie)
        return server.handler(request)
      },
      onResponse: ({ response }) => {
        cookies = Cookies.merge(cookies, Cookies.fromSetCookie(response.headers.getSetCookie()))
      }
    }
  })
  const getSession = Effect.fn("TestBrowser.getSession")(() =>
    Effect.tryPromise({
      try: () => sdk.getSession(),
      catch: BetterAuthError.fromOperationError("Session")
    })
  )
  return { client: makeBetterAuthClient(Effect.succeed(sdk)), headers, getSession }
}
