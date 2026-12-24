/**
 * Better Auth's own browser client. Imported only dynamically (BetterAuthClient.service.ts), so a page that never
 * signs in, switches or signs out does not download it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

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

import type { BrowserClient, PasskeyCalls, SettingsCalls } from "../BetterAuthClient.service.ts"

/** What the client is made with: nothing in the browser; a test names an address and a fetch of its own. */
type ClientOptions = Pick<NonNullable<Parameters<typeof createAuthClient>[0]>, "baseURL" | "fetchOptions">
type FreshPasskeyHeaders = R.ReadonlyRecord<string, string>

const pageHeaders: NonNullable<ClientOptions["fetchOptions"]> = {
  onRequest: (context) => {
    for (const [name, value] of R.toEntries(browserZoneHeaders(false))) context.headers.set(name, value)
  }
}

/** Better Auth's client with the organization plugin, at /api/auth on the page's own origin unless told otherwise.
 *
 * @category constructors
 */
export const makeBrowserClient = ({
  freshPasskeyHeaders,
  ...options
}: ClientOptions & { readonly freshPasskeyHeaders?: FreshPasskeyHeaders }) =>
  createAuthClient({
    ...options,
    plugins: [
      oauthProviderClient(),
      passkeyClient(),
      ...O.fromUndefinedOr(freshPasskeyHeaders).pipe(O.map(freshPasskeyPlugin), O.toArray),
      organizationClient({ teams: { enabled: true }, dynamicAccessControl: { enabled: true } }),
      emailOTPClient(),
      usernameClient(),
      // The second factor is a step of the sign-in card: the page stays, and the driver reads the methods from the answer.
      // decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
      twoFactorClient({ onTwoFactorRedirect: () => undefined })
    ]
  })

const freshPasskeyPlugin = (headers: FreshPasskeyHeaders) => ({
  id: "fresh-passkey-account",
  fetchPlugins: [
    {
      id: "fresh-passkey-account",
      name: "Fresh passkey account",
      hooks: {
        onRequest: ({ url, headers: requestHeaders }: { readonly url: URL | string; readonly headers: Headers }) => {
          const path = new URL(url).pathname
          if (
            Str.endsWith(path, "/passkey/generate-authenticate-options") ||
            Str.endsWith(path, "/passkey/verify-authentication") ||
            Str.endsWith(path, "/passkey/generate-register-options") ||
            Str.endsWith(path, "/passkey/verify-registration")
          ) {
            for (const [name, value] of R.toEntries(headers)) requestHeaders.set(name, value)
          }
        }
      }
    }
  ]
})

/**
 * The one client of a page. The session is an HttpOnly cookie the browser sends, so it holds no secret.
 *
 * @category constants
 */
const pageOptions = { fetchOptions: pageHeaders }
const native = makeBrowserClient(pageOptions)

/**
 * Session, account and organization operations used by the lazy browser driver.
 *
 * @category constants
 */
export const browserClient: BrowserClient = native

/**
 * Passkey operations for a Better Auth browser client. The plugin takes per-call fetch options for verification
 * only, so a fresh ceremony uses its own client with a hook for both the options and verification requests.
 *
 * @category constructors
 */
export const makePasskeyCalls = ({
  client,
  options
}: {
  readonly client: ReturnType<typeof makeBrowserClient>
  readonly options: ClientOptions
}): PasskeyCalls => {
  const ceremonyClient = (headers: FreshPasskeyHeaders | undefined) =>
    O.match(O.fromUndefinedOr(headers), {
      onNone: () => client,
      onSome: (freshPasskeyHeaders) => makeBrowserClient({ ...options, freshPasskeyHeaders })
    })

  return {
    add: ({ name, fetchOptions }) => ceremonyClient(fetchOptions?.headers).passkey.addPasskey({ name }),
    signIn: (options) => ceremonyClient(options?.fetchOptions?.headers).signIn.passkey(),
    list: (options) => client.passkey.listUserPasskeys(options),
    remove: client.passkey.deletePasskey
  }
}

/**
 * Passkey operations started by the member from this browser.
 *
 * @category constants
 */
export const passkeys = makePasskeyCalls({ client: native, options: pageOptions })

/**
 * Start social sign-in. The server holds the client secret and checks the provider profile.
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

/**
 * The client's native account operations with the installed plugins and the host's authenticator status read.
 *
 * @category constructors
 */
export const makeSettingsCalls = (client: ReturnType<typeof makeBrowserClient>): SettingsCalls => ({
  currentSession: (options) =>
    client.getSession({ query: { disableCookieCache: true, disableRefresh: true }, ...options }),
  listSessions: (options) => client.listSessions(options),
  revokeSession: client.revokeSession,
  changePassword: client.changePassword,
  connectDiscord: (options) =>
    client.linkSocial({
      provider: "discord",
      callbackURL: "/settings/security",
      errorCallbackURL: "/settings/security?link=discord",
      ...options
    }),
  listLinkedLogins: (options) => client.listAccounts(options),
  listConsentedApps: (options) => client.oauth2.getConsents(options),
  appName: ({ clientId, ...options }) => client.oauth2.publicClient({ query: { client_id: clientId }, ...options }),
  revokeConsent: client.oauth2.deleteConsent,
  authenticatorStatus: ({ fetchOptions }) =>
    client.$fetch("/authenticator/settings", { ...fetchOptions, method: "GET" }),
  requestEnrollmentCode: (body) => client.emailOtp.sendVerificationOtp({ ...body, type: "sign-in" }),
  redeemEnrollmentCode: client.signIn.emailOtp,
  enrollAuthenticator: client.twoFactor.enable,
  verifyAuthenticator: client.twoFactor.verifyTotp,
  regenerateBackupCodes: client.twoFactor.generateBackupCodes
})

/**
 * Account settings requests in the browser.
 *
 * @category constants
 */
export const settingsCalls = makeSettingsCalls(native)
