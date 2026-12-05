/**
 * The one list of Better Auth plugins this app adds to the base rules (`authRules`), each declared once with the
 * stores it runs on. Both constructions read it: the D1 one (SignIn.route.ts) takes the declarations that run on
 * both stores, the PostgreSQL one (TrialSignIn.route.ts) takes them all, and `bun run beep app auth schema` checks
 * each store's tables against the same list.
 *
 * **Details**
 *
 * A plugin with no tables, or whose tables both stores hold, runs on `Both`. A plugin that needs native transactions,
 * or whose tables only PostgreSQL holds, runs on `Postgres`. The authentication guide describes how to change the schema.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"

const optional = <A>(value: O.Option<A> | undefined): ReadonlyArray<A> =>
  O.toArray(O.isOption(value) ? value : O.none())
import { signInCodes } from "./AuthOptions.config.ts"
import { authenticator } from "./Authenticator.config.ts"
import { browserHandoff } from "./BrowserHandoff.config.ts"
import { loopbackIssuer, oauthAndMcp } from "./McpIssuer.config.ts"
import { accountOperators } from "./Operators.config.ts"
import { stagePasskeys } from "./Passkey.config.ts"
import { memberUsernames } from "./Username.config.ts"
import { browserAccounts } from "./internal/browserAccounts.ts"

/**
 * Every plugin this app adds to the base rules, in order. A part that needs a runtime value (a delivery, a
 * directory's token) is left out when the construction has none. A new plugin is one more line here.
 *
 * @category constants
 */
export const authPlugins = (input: {
  /** Account recovery on the browser handler of the dedicated PostgreSQL stage. */
  readonly recovery?: AuthPluginDeclaration
  /** The exact deployment origin for WebAuthn; none when this handler serves no passkeys. */
  readonly passkeySite: O.Option<URL>
  /** The browser challenge configured for this website. */
  readonly challenge: O.Option<AuthPluginDeclaration>
  /** The private registry for this browser authentication handler. */
  readonly usernames: O.Option<UsernameClient>
  /** Where sign-in codes go; none offers no sign-in by code. */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /** The configured directory declaration for the directory adapter. */
  readonly directory: O.Option<AuthPluginDeclaration>
  /** The origin that signs MCP access tokens. Unset uses the loopback issuer. */
  readonly issuer?: string
  /** Accounts named as operators. None means the stage named nobody. */
  readonly operators?: ReadonlyArray<string>
  /** Organization billing, present only when a test key and webhook secret are configured. */
  readonly billing?: O.Option<AuthPluginDeclaration>
  /** Dub lead tracking, present only when a token is configured. */
  readonly dub?: O.Option<AuthPluginDeclaration>
}): ReadonlyArray<AuthPluginDeclaration> => [
  oauthAndMcp(input.issuer ?? loopbackIssuer),
  ...O.toArray(input.challenge),
  authenticator,
  accountOperators({ operators: input.operators ?? [] }),
  ...O.toArray(O.fromUndefinedOr(input.recovery)),
  ...input.passkeySite.pipe(O.map(stagePasskeys), O.toArray),
  ...input.usernames.pipe(O.map(memberUsernames), O.toArray),
  browserAccounts,
  browserHandoff,
  ...input.signInCodes.pipe(O.map(signInCodes), O.toArray),
  ...O.toArray(input.directory),
  ...optional(input.billing),
  ...optional(input.dub)
]
