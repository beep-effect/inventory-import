/**
 * Better Auth's own browser client. Imported only dynamically (BetterAuthClient.service.ts), so a page that never
 * signs in, switches or signs out does not download it.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"

import { createAuthClient } from "better-auth/client"
import { emailOTPClient, lastLoginMethodClient, organizationClient } from "better-auth/client/plugins"

import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import type { BrowserClient } from "../BetterAuthClient.service.ts"
import { lastLoginMethodCookie } from "../LastLoginMethod.schema.ts"

/** What the client is made with: nothing in the browser; a test names an address and a fetch of its own. */
type ClientOptions = Pick<NonNullable<Parameters<typeof createAuthClient>[0]>, "baseURL" | "fetchOptions">

/**
 * Better Auth's client with the organization, email-code and last-sign-in plugins, at /api/auth on the page's own
 * origin unless told otherwise. The last-sign-in plugin reads the cookie the server names (`lastLoginMethodCookie`).
 */
export const makeBrowserClient = (options: ClientOptions) =>
  createAuthClient({
    ...options,
    plugins: [organizationClient(), emailOTPClient(), lastLoginMethodClient({ cookieName: lastLoginMethodCookie })]
  })

/** The one client of a page. The session is an HttpOnly cookie the browser sends, so it holds no secret. */
export const browserClient: BrowserClient = makeBrowserClient({
  fetchOptions: {
    onRequest: (context) => {
      for (const [name, value] of R.toEntries(browserZoneHeaders(false))) context.headers.set(name, value)
    }
  }
})
