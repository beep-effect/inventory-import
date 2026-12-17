/**
 * Better Auth's own browser client. Imported only dynamically (BetterAuthClient.service.ts), so a page that never
 * signs in, switches or signs out does not download it.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"

import { oauthProviderClient } from "@better-auth/oauth-provider/client"
import { passkeyClient } from "@better-auth/passkey/client"
import { createAuthClient } from "better-auth/client"
import {
  emailOTPClient,
  oneTapClient,
  organizationClient,
  twoFactorClient,
  usernameClient
} from "better-auth/client/plugins"

import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import type { BrowserClient } from "../BetterAuthClient.service.ts"

/** What the client is made with: nothing in the browser; a test names an address and a fetch of its own. */
type ClientOptions = Pick<NonNullable<Parameters<typeof createAuthClient>[0]>, "baseURL" | "fetchOptions">

const pageHeaders: NonNullable<ClientOptions["fetchOptions"]> = {
  onRequest: (context) => {
    for (const [name, value] of R.toEntries(browserZoneHeaders(false))) context.headers.set(name, value)
  }
}

/** Better Auth's client with the organization plugin, at /api/auth on the page's own origin unless told otherwise.
 *
 * @category constructors
 */
export const makeBrowserClient = (options: ClientOptions) =>
  createAuthClient({
    ...options,
    plugins: [
      oauthProviderClient(),
      passkeyClient(),
      organizationClient({ teams: { enabled: true }, dynamicAccessControl: { enabled: true } }),
      emailOTPClient(),
      usernameClient(),
      // The second factor is a step of the sign-in card: the page stays, and the driver reads the methods from the answer.
      // decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
      twoFactorClient({ onTwoFactorRedirect: () => undefined })
    ]
  })

/**
 * The one client of a page. The session is an HttpOnly cookie the browser sends, so it holds no secret.
 *
 * @category constants
 */
const native = makeBrowserClient({ fetchOptions: pageHeaders })

/**
 * Session, account and organization operations used by the lazy browser driver.
 *
 * @category constants
 */
export const browserClient: BrowserClient = native

/**
 * Passkey operations started by the member from this browser.
 *
 * @category constants
 */
export const passkeys = {
  add: native.passkey.addPasskey,
  signIn: native.signIn.passkey,
  list: native.passkey.listUserPasskeys,
  remove: native.passkey.deletePasskey
}

/**
 * Start Google or Microsoft sign-in. The server holds the client secret and refuses an address with no verified account.
 *
 * @category constants
 */
export const socialSignIn = {
  start: native.signIn.social
}

/**
 * Start single sign-on for a work email. The server finds the organization's provider by the email's domain and
 * answers with its address, which the client's redirect follows. `ssoClient` adds only types, so the path is asked
 * directly.
 *
 * @category constants
 */
export const ssoSignIn = {
  start: native.$fetch
}

/**
 * A client with Google One Tap for a configured client id. Its `oneTap` shows the prompt; a dismissed prompt resolves
 * and leaves the page where it is.
 *
 * @category constructors
 */
export const googleOneTapClient = (clientId: string) =>
  createAuthClient({
    fetchOptions: pageHeaders,
    plugins: [oneTapClient({ clientId, promptOptions: { maxAttempts: 0 } })]
  })
