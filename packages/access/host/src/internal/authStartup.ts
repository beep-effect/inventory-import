/**
 * What both sign-in Workers read before Better Auth starts: the settings, the named operators, the sign-in
 * providers, the username directory when one is wired, and the billing and lead plugins those settings turn on.
 * {@link authStartup} assembles these values into an {@link AuthStartup}.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"

import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { UsernameDirectory } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { Invariant } from "@inventory/kernel/Invariant"

import type { AuthSettings } from "../Auth.config.ts"
import { authSettings } from "../Auth.config.ts"
import type { AuthPluginDeclaration } from "../AuthComposition.config.ts"
import { configuredDub } from "../DubLead.config.ts"
import { BillingTrialPrice, configuredBilling } from "../OrganizationBilling.config.ts"
import type { SocialProviders } from "../SocialSignIn.config.ts"
import { configuredProviders, googleOneTap } from "../SocialSignIn.config.ts"

/**
 * The settings and services {@link authStartup} assembles for a sign-in Worker to start Better Auth.
 *
 * @category models
 */
export interface AuthStartup {
  readonly settings: AuthSettings
  readonly operators: ReadonlyArray<string>
  readonly providers: SocialProviders
  readonly usernames: O.Option<UsernameClient>
  readonly oneTap: O.Option<AuthPluginDeclaration>
  readonly billing: O.Option<AuthPluginDeclaration>
  readonly dub: O.Option<AuthPluginDeclaration>
  readonly keys: BetterAuthSettings
}

/**
 * Builds the shared {@link AuthStartup} for both sign-in Workers from {@link authSettings}. If
 * {@link configuredBilling} finds a partial billing configuration, startup fails before the Worker serves
 * requests.
 *
 * @category constructors
 */
export const authStartup = Effect.fn("authStartup")(function* (build: {
  readonly production: boolean
  readonly postgresAuth?: boolean
  readonly stripeTrial?: boolean
}): Effect.fn.Return<AuthStartup, Config.ConfigError> {
  const registry = yield* Effect.serviceOption(UsernameDirectory)
  const settings = yield* authSettings(build)
  const providers = configuredProviders(settings)
  const trialPrice =
    build.stripeTrial === true
      ? yield* Config.schema(BillingTrialPrice, "AUTH_INTEGRATION_STRIPE_PRICE").pipe(Config.option)
      : O.none()
  const billing = yield* configuredBilling({
    secretKey: settings.stripeSecretKey,
    webhookSecret: settings.stripeWebhookSecret,
    trialPrice
  }).pipe(
    Effect.catchTag("BillingSecretsIncomplete", (failure) => Effect.die(Invariant.make({ message: failure.message })))
  )
  return {
    settings,
    operators: settings.organizationCreation.operators,
    providers,
    usernames: O.map(registry, ({ client }) => client),
    oneTap: googleOneTap(providers.google),
    billing,
    dub: configuredDub(settings.dubToken),
    keys: BetterAuthSettings.make({
      secret: settings.secret,
      publicUrl: settings.publicUrl,
      production: build.production
    })
  }
})
