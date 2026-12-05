import * as Context from "effect/Context"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"

import type { SCIMOptions } from "@better-auth/scim"
import { scim } from "@better-auth/scim"

import { authOptions } from "@inventory/access-host/AuthOptions"

/** The site's existing session, cookie and organization configuration, with a directory on the trial database. */
type TrialAuth = {
  readonly database: Parameters<typeof authOptions>[0]["database"]
  readonly secret: Redacted.Redacted<string>
  readonly baseURL: O.Option<string>
}

export const trialSite = ({ database, secret, baseURL }: TrialAuth) =>
  authOptions({
    database,
    secret,
    baseURL,
    secureCookies: false,
    rateLimit: true,
    pwnedPasswordCheck: false,
    mayCreateAccount: O.some(
      (email) => Redacted.value(email) === "editor@example.test" || Redacted.value(email) === "rollback@example.test"
    ),
    passwordToVerify: O.none(),
    backgroundTasks: O.none(),
    logContext: Context.empty()
  })

export const trialOptions = (
  options: TrialAuth & {
    readonly directory: Pick<SCIMOptions, "connections" | "projection" | "identity">
  }
) => {
  const site = trialSite(options)
  const plugin = scim(options.directory)
  // The pin types the three optional managed-connection tables as possibly undefined.
  const schema = Struct.omit(plugin.schema, [
    "scimManagedConnection",
    "scimManagedCredential",
    "scimManagedConnectionEvent"
  ])
  return {
    ...site,
    emailAndPassword: { ...site.emailAndPassword, disableSignUp: true },
    plugins: [...site.plugins, { ...plugin, schema }]
  }
}
