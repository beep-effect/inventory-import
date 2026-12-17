/**
 * Access and sign-in services for a website with the dedicated trial's Hyperdrive binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { D1 } from "@beep/d1/D1"

import { heldDirectoryChanges } from "@inventory/access-host/HeldDirectoryChanges"
import type { AccessLive } from "@inventory/access-host/Host"
import { AccessAdaptersD1, accessServices } from "@inventory/access-host/Host"
import { integrationSwitches } from "@inventory/access-host/IntegrationStage"
import { trialConnection } from "@inventory/access-host/TrialPostgres"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { trialTurnstile } from "@inventory/access-host/TrialTurnstile"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { Invariant } from "@inventory/kernel/Invariant"

import { McpItemsFromImports } from "./App.layer.ts"
import { trialMail } from "./SignInCodeDelivery.layer.ts"

const hasText = S.is(S.NonEmptyString)

/**
 * Builds the site's directory and sign-in layers from the trial bindings. Hyperdrive supplies its connection
 * string inside the request that opens the pool.
 *
 * @category layers
 */
export const trialSite = ({
  bindings,
  hyperdrive,
  http
}: {
  readonly bindings: Pick<
    Env,
    | "DB"
    | "BETTER_AUTH_URL"
    | "AUTH_TURNSTILE_SITE_KEY"
    | "AUTH_TURNSTILE_SECRET"
    | "AUTH_EMAIL"
    | "AUTH_EMAIL_FROM"
    | "AUTH_RESEND_KEY"
    | "AUTH_RESEND_TO"
    | "AUTH_SCIM_TOKEN"
    | "AUTH_TRIAL_ACCESS_ONLY"
    | "AUTH_TRIAL_PLUGIN_ROUTES"
  >
  readonly http: HttpClient.HttpClient
  readonly hyperdrive: Hyperdrive
}) => {
  const connection = trialConnection(Effect.sync(() => hyperdrive.connectionString))
  const { ready, delivery } = trialMail({
    accessOnly: bindings.AUTH_TRIAL_ACCESS_ONLY === "true",
    binding: bindings.AUTH_EMAIL,
    from: bindings.AUTH_EMAIL_FROM,
    resendKey: bindings.AUTH_RESEND_KEY,
    recipient: bindings.AUTH_RESEND_TO,
    http
  })
  // The integration stage's own config turns on the test keys and the plugin routes; anywhere else either is refused.
  const switches = integrationSwitches({
    baseURL: bindings.BETTER_AUTH_URL,
    sitekey: bindings.AUTH_TURNSTILE_SITE_KEY,
    secret: bindings.AUTH_TURNSTILE_SECRET,
    pluginRoutes: bindings.AUTH_TRIAL_PLUGIN_ROUTES
  })
  const widget = trialTurnstile({
    testKeys: Result.isSuccess(switches) && switches.success.testKeys,
    baseURL: bindings.BETTER_AUTH_URL,
    sitekey: bindings.AUTH_TURNSTILE_SITE_KEY,
    secret: O.map(O.fromUndefinedOr(bindings.AUTH_TURNSTILE_SECRET), Redacted.make)
  })
  const agentItems = McpItemsFromImports.pipe(
    Layer.provide(ImportStoreD1),
    Layer.provide(D1.layer({ db: bindings.DB })),
    Layer.provide(SecureRandom.layerWebCrypto)
  )
  const auth =
    ready && Result.isSuccess(widget) && Result.isSuccess(switches) && hasText(bindings.AUTH_SCIM_TOKEN)
      ? trialSignIn({
          connection,
          d1: bindings.DB,
          production: import.meta.env.PROD,
          credential: Redacted.make(bindings.AUTH_SCIM_TOKEN),
          challenge: widget.success,
          pluginRoutes: switches.success.pluginRoutes,
          delivery,
          agentItems
        })
      : Invariant.make({ message: "The authentication trial is missing a required binding." }).pipe(
          Effect.die,
          Layer.effect(BetterAuth)
        )
  const access: typeof AccessLive = (build) =>
    accessServices({
      ...build,
      postgresAuth: true,
      trialPluginRoutes: Result.isSuccess(switches) && switches.success.pluginRoutes,
      passkey: true,
      authenticator: true,
      emailCode: O.isSome(delivery),
      // Its PostgreSQL store serves organization SSO (`organizationSso`); the D1 site does not.
      sso: true,
      widgetSiteKey: bindings.AUTH_TURNSTILE_SITE_KEY
    }).pipe(Layer.provideMerge(Layer.merge(AccessAdaptersD1, heldDirectoryChanges(connection))))
  return { auth, access }
}
