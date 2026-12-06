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

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { loopbackIssuer } from "@beep/better-auth/BetterAuth"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { signInCodes } from "./AuthOptions.config.ts"
import { authenticator } from "./Authenticator.config.ts"
import { browserHandoff } from "./BrowserHandoff.config.ts"
import { oauthAndMcp } from "./McpIssuer.config.ts"
import { accountOperators } from "./Operators.config.ts"
import { stagePasskeys } from "./Passkey.config.ts"
import { memberUsernames } from "./Username.config.ts"
import { browserAccounts } from "./internal/browserAccounts.ts"
import { $I } from "./internal/identity.ts"

/** The two choices a construction may leave out, each with what it starts as. */
class LeftOutChoices extends S.Opaque<LeftOutChoices, { readonly brand: unique symbol }>()(
  S.Struct({
    issuer: S.String.pipe(
      S.annotateKey({ description: "The origin that signs MCP access tokens. Left out: the loopback issuer" }),
      S.withConstructorDefault(Effect.succeed(loopbackIssuer))
    ),
    operators: S.Array(S.String).pipe(
      S.annotateKey({ description: "Accounts named as operators. Left out: nobody" }),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe($I.annotate("LeftOutChoices", { description: "The plugin list's choices that start with a value" }))
) {}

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
}): ReadonlyArray<AuthPluginDeclaration> => {
  const { issuer, operators } = LeftOutChoices.make(input)
  return [
    oauthAndMcp(issuer),
    ...O.toArray(input.challenge),
    authenticator,
    accountOperators({ operators }),
    ...O.toArray(O.fromUndefinedOr(input.recovery)),
    ...input.passkeySite.pipe(O.map(stagePasskeys), O.toArray),
    ...input.usernames.pipe(O.map(memberUsernames), O.toArray),
    browserAccounts,
    browserHandoff,
    ...input.signInCodes.pipe(O.map(signInCodes), O.toArray),
    ...O.toArray(input.directory)
  ]
}
