/**
 * The one list of Better Auth plugins this app adds to the base rules (`authRules`), each declared once with the
 * stores it runs on. Both constructions read it: the D1 one (SignIn.route.ts) takes the declarations that run on
 * both stores, the PostgreSQL one (TrialSignIn.route.ts) takes them all, and `bun run beep app auth schema` checks
 * each store's tables against the same list.
 *
 * A plugin with no tables, or whose tables both stores hold, runs on `Both`. A plugin that needs native transactions,
 * or whose tables only PostgreSQL holds, runs on `Postgres`. The recipe for adding one is docs/auth.md, "Changing the
 * schema".
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { signInCodes } from "./AuthOptions.config.ts"
import { directoryPlugins } from "./DirectoryHandoff.adapter.ts"

/**
 * Every plugin this app adds to the base rules, in order. A part that needs a runtime value (a delivery, a
 * directory's token) is left out when the construction has none. A new plugin is one more line here.
 *
 * @category constants
 */
export const authPlugins = (input: {
  /** Where sign-in codes go; none offers no sign-in by code. */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /** The directory's bearer token; none serves no directory. */
  readonly directory: O.Option<Redacted.Redacted<string>>
}): ReadonlyArray<AuthPluginDeclaration> => [
  ...O.toArray(O.map(input.signInCodes, signInCodes)),
  ...O.toArray(O.map(input.directory, directoryPlugins))
]
