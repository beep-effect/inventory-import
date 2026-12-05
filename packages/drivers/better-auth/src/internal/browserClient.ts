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
import { emailOTPClient, organizationClient, twoFactorClient, usernameClient } from "better-auth/client/plugins"

import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import type { BrowserClient } from "../BetterAuthClient.service.ts"

/** What the client is made with: nothing in the browser; a test names an address and a fetch of its own. */
type ClientOptions = Pick<NonNullable<Parameters<typeof createAuthClient>[0]>, "baseURL" | "fetchOptions">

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
      twoFactorClient({ twoFactorPage: "/?verify=authenticator" })
    ]
  })

/**
 * The one client of a page. The session is an HttpOnly cookie the browser sends, so it holds no secret.
 *
 * @category constants
 */
const native = makeBrowserClient({
  fetchOptions: {
    onRequest: (context) => {
      for (const [name, value] of R.toEntries(browserZoneHeaders(false))) context.headers.set(name, value)
    }
  }
})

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
