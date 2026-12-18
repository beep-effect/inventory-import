/**
 * Builds Better Auth for session reads on the model Worker. The site handles sign-in, sign-out and migrations.
 * Both Workers must agree on the secret, cookie settings and database tables for a site-issued session to work.
 *
 * **Details**
 *
 * decision: 2026-11-26-model-worker-sign-in-adapter
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { Database as AuthDatabase } from "@alchemy.run/better-auth/Database"

import { BetterAuth, loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { AuthSecret, resolveAuthSecret } from "@beep/better-auth/BetterAuthSession"

import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { authRules } from "@inventory/access-host/AuthOptions"
import { oauthAndMcp } from "@inventory/access-host/McpIssuer"
import { SessionLookupOnBinding } from "@inventory/access-host/SessionLookup"
import { Invariant } from "@inventory/kernel/Invariant"

import { secretBinding, secureCookiesBinding } from "./Bindings.rules.ts"

/**
 * What the stack tells this Worker about the site's cookie: whether it is a Secure one (`__Secure-` before its name).
 * The site's rule makes it Secure exactly when its address is `https:`, which every deployed stage's is, and not under
 * `alchemy dev`, where the site answers on `http://localhost:1337`. Unset reads Secure. Read when the Worker starts,
 * since Better Auth names its cookie once.
 *
 * @category constants
 */
export const secureCookiesSetting = Config.Boolean(secureCookiesBinding).pipe(Config.withDefault(true))

/**
 * The site's signing secret, read from this Worker's settings in each execution, never while the Worker is put
 * together: a setting read then would be bound to the Worker from whatever the deploying machine holds. It must be
 * the site's own, 32 characters or more; none, or a short one, is a fault of the stack, not of the request, so the
 * call ends as a 500 and no session is read.
 */
const siteSecret = Effect.gen(function* () {
  const given = yield* Config.option(Config.Redacted(secretBinding))
  // Never a secret of this Worker's own making: only the site's reads the site's cookies.
  const choice = yield* Effect.fromResult(resolveAuthSecret({ secret: given, production: true }))
  return yield* AuthSecret.match(choice, {
    Configured: ({ secret }) => Effect.succeed(secret),
    Ephemeral: () =>
      Effect.die(
        Invariant.make({ message: "A secret of the model Worker's own would read no session the site signed." })
      )
  })
}).pipe(
  // The stack binds the site's secret to this Worker: a setting that cannot be read, or one too short, is a deploy's.
  Effect.catchTags({
    ConfigError: () =>
      Effect.die(Invariant.make({ message: `The model Worker's ${secretBinding} setting could not be read.` })),
    BetterAuthConfigError: (refused) => Effect.die(Invariant.make({ message: refused.message }))
  })
)

/**
 * `@beep/better-auth`'s `BetterAuth` over Alchemy's, on the database `AuthDatabase` gives. `session` reads the cookie
 * of the headers it is given and decodes the answer as the site's driver does (`authSessionOf`), end time included;
 * `handle` answers every request 404, since sign-in is the site's. Nobody can make an account or sign in with a
 * password through this construction, whatever reaches it.
 *
 * **Example** (Defaulting to secure cookies for the sign-in layer)
 *
 * ```ts
 * import * as ConfigProvider from "effect/ConfigProvider"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { ModelSignIn, secureCookiesSetting } from "./SignIn.layer.ts"
 *
 * const secure = Effect.runSync(secureCookiesSetting.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({})))))
 * secure // => true
 * Layer.isLayer(ModelSignIn({ secureCookies: secure })) // => true
 * ```
 *
 * @category layers
 */
export const ModelSignIn = (settings: { readonly secureCookies: boolean }) => {
  const rules = authRules({
    baseURL: O.none(),
    secureCookies: settings.secureCookies,
    pwnedPasswordCheck: false,
    mayCreateAccount: O.some(() => false),
    passwordToVerify: O.some(() => O.none()),
    backgroundTasks: O.none(),
    rateLimit: true
  })
  return BetterAuth.sessionsFrom({
    ...rules,
    // Register the jwks and oauthConsent models without mounting endpoints. The binding supplies
    // the stage issuer on each admin call (a workers.dev URL can be assigned after this Worker).
    plugins: [...rules.plugins, ...oauthAndMcp(loopbackIssuer).plugins],
    mcpIssuer: loopbackIssuer,
    // Never renewed here: a read past the session's first day would move its stored end on and set a renewed
    // cookie this Worker cannot hand back, and the site's next read would then find nothing to renew, so the
    // browser's cookie would keep its first end and sign a daily user out a week after signing in. The site's
    // Worker answers the browser, so only its reads renew (`authRules`'s `updateAge`).
    session: { ...rules.session, disableSessionRefresh: true },
    secret: siteSecret
  })
}

/**
 * Alchemy's Better Auth database over the D1 binding `database` reads in each execution: the site's database, which
 * the stack binds to both Workers. No migration is offered, so none can run.
 *
 * @category layers
 */
export { authDatabaseOver } from "@inventory/access-host/AuthDatabase"

/**
 * The one session lookup on this Worker, over the two stores it is given: Better Auth on Alchemy's package
 * (`ModelSignIn`) on `auth`, the member directory `directory`, and whether the site's cookie is a Secure one. The Worker
 * gives it the site's D1 database for both (`ModelWorker.main.ts`) and a test gives it stores in memory, so the lookup a
 * test runs is the Worker's own. It gives the directory and Better Auth beside the lookup, so the access model's stores
 * name people through the same Better Auth (`ModelServices.layer.ts`).
 *
 * @category layers
 */
export const sessionsOver = <E, R, E2, R2>(stores: {
  readonly auth: Layer.Layer<AuthDatabase, E, R>
  readonly directory: Layer.Layer<MemberDirectory, E2, R2>
  readonly secureCookies: boolean
}) => {
  const signIn = ModelSignIn({ secureCookies: stores.secureCookies }).pipe(Layer.provide(stores.auth))
  return SessionLookupOnBinding.pipe(Layer.provideMerge(stores.directory.pipe(Layer.provideMerge(signIn))))
}
