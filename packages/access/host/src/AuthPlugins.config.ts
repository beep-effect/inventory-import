/**
 * {@link authPlugins} lists the Better Auth plugins this app adds to the base rules (`authRules`). Each
 * {@link AuthPluginDeclaration} names the stores its plugin runs on. Both constructions read it: the D1 one
 * (SignIn.route.ts) takes the declarations that run on both stores, the PostgreSQL one (TrialSignIn.route.ts)
 * takes them all, and `bun run beep app auth schema` checks each store's tables against the same list.
 *
 * **Details**
 *
 * A plugin with no tables, or whose tables both stores hold, runs on `Both`. A plugin that needs native transactions,
 * or whose tables only PostgreSQL holds, runs on `Postgres`. The authentication guide describes how to change the schema.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { signInCodes } from "./AuthOptions.config.ts"
import { authenticator } from "./Authenticator.config.ts"
import { browserHandoff } from "./BrowserHandoff.config.ts"
import { keyRuleDeclaration } from "./KeyRules.config.ts"
import { mcpIssuer, oauthAndMcp } from "./McpIssuer.config.ts"
import { accountOperators } from "./Operators.config.ts"
import { organizationKeys } from "./OrganizationKeys.config.ts"
import { stagePasskeys } from "./Passkey.config.ts"
import { organizationSso } from "./Sso.config.ts"
import { memberUsernames } from "./Username.config.ts"
import type { WorkspaceLinks } from "./WorkspaceLinks.config.ts"
import { workspaceLinks } from "./WorkspaceLinks.config.ts"
import { browserAccounts } from "./internal/browserAccounts.ts"

/**
 * Every plugin this app adds to the base rules, in order, each as an {@link AuthPluginDeclaration}. A part that
 * needs a runtime value (a delivery, a directory's token) is left out when the construction has none. A new
 * plugin is one more line here.
 *
 * @category constants
 */
export const authPlugins = (input: {
  /** Account recovery on the browser handler of the dedicated PostgreSQL stage. */
  readonly recovery?: AuthPluginDeclaration
  /** Agent Auth on the dedicated PostgreSQL stage. */
  readonly agent?: AuthPluginDeclaration
  /**
   * The exact deployment origin {@link stagePasskeys} uses for WebAuthn. Absent when this handler serves no
   * passkeys.
   */
  readonly passkeySite: O.Option<URL>
  /** A site with a private review mailbox can offer individual demo workspaces through {@link workspaceLinks}. */
  readonly demo?: O.Option<WorkspaceLinks>
  /** The browser challenge configured for this website. */
  readonly challenge: O.Option<AuthPluginDeclaration>
  /** The private registry that {@link memberUsernames} uses for this browser authentication handler. */
  readonly usernames: O.Option<UsernameClient>
  /** Delivery for {@link signInCodes} and invitations. None offers no email code and sends no invitation. */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /** The configured directory declaration for the directory adapter. */
  readonly directory: O.Option<AuthPluginDeclaration>
  /** The origin that signs MCP access tokens. If omitted, {@link mcpIssuer} uses the loopback issuer. */
  readonly issuer?: string
  /**
   * Operator accounts for {@link accountOperators} and {@link workspaceLinks}. None means the stage named
   * nobody.
   */
  readonly operators?: ReadonlyArray<string>
  /** Google One Tap, present only when the Google client is configured. */
  readonly oneTap?: O.Option<AuthPluginDeclaration>
  /** Organization billing, present only when a test key and webhook secret are configured. */
  readonly billing?: O.Option<AuthPluginDeclaration>
  /** Dub lead tracking, present only when a token is configured. */
  readonly dub?: O.Option<AuthPluginDeclaration>
}): ReadonlyArray<AuthPluginDeclaration> => [
  oauthAndMcp(O.fromUndefinedOr(input.issuer).pipe(mcpIssuer)),
  organizationKeys,
  keyRuleDeclaration,
  ...O.toArray(input.challenge),
  // Refuse support-session writes before the authenticator consumes an enrollment proof.
  accountOperators({ operators: O.fromUndefinedOr(input.operators).pipe(O.toArray, A.flatten) }),
  authenticator,
  ...O.toArray(O.fromUndefinedOr(input.recovery)),
  ...input.passkeySite.pipe(O.map(stagePasskeys), O.toArray),
  ...O.fromUndefinedOr(input.demo).pipe(
    O.flatten,
    O.map((links) =>
      workspaceLinks({ links, operators: O.fromUndefinedOr(input.operators).pipe(O.toArray, A.flatten) })
    ),
    O.toArray
  ),
  ...input.usernames.pipe(O.map(memberUsernames), O.toArray),
  browserAccounts,
  browserHandoff,
  ...input.signInCodes.pipe(O.map(signInCodes), O.toArray),
  ...O.toArray(input.directory),
  ...O.toArray(O.fromUndefinedOr(input.agent)),
  organizationSso,
  ...O.fromUndefinedOr(input.oneTap).pipe(O.flatten, O.toArray),
  ...O.fromUndefinedOr(input.billing).pipe(O.flatten, O.toArray),
  ...O.fromUndefinedOr(input.dub).pipe(O.flatten, O.toArray)
]
