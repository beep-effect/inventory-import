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

import { multiSession } from "better-auth/plugins/multi-session"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { signInCodes } from "./AuthOptions.config.ts"

// Better Auth tracks this browser's signed cookies and revokes their sessions on sign-out.
const deviceSessions = multiSession()
const browserAccounts: AuthPluginDeclaration = {
  id: deviceSessions.id,
  stores: PluginStores.Enum.Both,
  plugins: [{ ...deviceSessions, endpoints: {} }],
  disabledPaths: []
}

/**
 * Every plugin this app adds to the base rules, in order. A part that needs a runtime value (a delivery, a
 * directory's token) is left out when the construction has none. A new plugin is one more line here.
 *
 * @category constants
 */
export const authPlugins = (input: {
  /** Where sign-in codes go; none offers no sign-in by code. */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /** The configured directory declaration for the directory adapter. */
  readonly directory: O.Option<AuthPluginDeclaration>
}): ReadonlyArray<AuthPluginDeclaration> => [
  browserAccounts,
  ...O.toArray(O.map(input.signInCodes, signInCodes)),
  ...O.toArray(input.directory)
]
