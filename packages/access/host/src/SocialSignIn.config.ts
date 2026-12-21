/**
 * Google, Microsoft and Discord sign-in use {@link socialAuthOptions}. {@link googleOneTap} enables Google One Tap.
 * {@link configuredProviders} includes a provider only when its client ID and secret are both set.
 * Google and Microsoft open existing verified accounts. Discord requires a verified address and
 * an explicit link for an existing account. The sign-up policy applies to new Discord users.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"

import type { BetterAuthOptions } from "better-auth"
import { oneTap } from "better-auth/plugins/one-tap"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

/**
 * A provider's public client id and its secret, paired by {@link configuredProviders}.
 *
 * @category models
 */
export interface ProviderClient {
  readonly clientId: string
  readonly clientSecret: Redacted.Redacted<string>
}

/**
 * The providers selected by {@link configuredProviders} for use by {@link socialAuthOptions}.
 *
 * @category models
 */
export interface SocialProviders {
  readonly google: O.Option<ProviderClient>
  readonly discord: O.Option<ProviderClient>
  readonly microsoft: O.Option<ProviderClient>
}

/**
 * Pair a client id with its secret. Either one missing leaves the provider off.
 * {@link socialAuthOptions} uses the resulting {@link SocialProviders}. {@link googleOneTap} uses the Google client.
 *
 * @category constructors
 */
export const configuredProviders = (input: {
  readonly googleClientId: O.Option<string>
  readonly googleClientSecret: O.Option<Redacted.Redacted<string>>
  readonly discordClientId: O.Option<string>
  readonly discordClientSecret: O.Option<Redacted.Redacted<string>>
  readonly microsoftClientId: O.Option<string>
  readonly microsoftClientSecret: O.Option<Redacted.Redacted<string>>
}): SocialProviders => ({
  google: O.all({ clientId: input.googleClientId, clientSecret: input.googleClientSecret }),
  discord: O.all({ clientId: input.discordClientId, clientSecret: input.discordClientSecret }),
  microsoft: O.all({ clientId: input.microsoftClientId, clientSecret: input.microsoftClientSecret })
})

const googleProvider = (client: ProviderClient) => ({
  clientId: client.clientId,
  clientSecret: Redacted.value(client.clientSecret),
  disableSignUp: true
})

const discordProvider = (client: ProviderClient) => ({
  clientId: client.clientId,
  clientSecret: Redacted.value(client.clientSecret)
})

const microsoftProvider = (client: ProviderClient) => ({
  clientId: client.clientId,
  clientSecret: Redacted.value(client.clientSecret),
  disableSignUp: true,
  disableProfilePhoto: true
})

/**
 * Better Auth's social providers and its verified-email linking rule, or nothing when
 * {@link configuredProviders} leaves all providers off.
 * Google and Microsoft use Better Auth's verified-address rule. The user validation hook in
 * `AuthOptions.config.ts` also requires an explicit link for Discord.
 *
 * @category constructors
 */
export const socialAuthOptions = (
  configured: O.Option<SocialProviders>
): Pick<BetterAuthOptions, "socialProviders" | "account"> | Record<string, never> => {
  const google = O.flatMap(configured, (providers) => providers.google)
  const microsoft = O.flatMap(configured, (providers) => providers.microsoft)
  const discord = O.flatMap(configured, (providers) => providers.discord)
  if (O.isNone(google) && O.isNone(microsoft) && O.isNone(discord)) return {}
  return {
    socialProviders: R.getSomes({
      google: O.map(google, googleProvider),
      discord: O.map(discord, discordProvider),
      microsoft: O.map(microsoft, microsoftProvider)
    }),
    account: { accountLinking: { enabled: true } }
  }
}

/**
 * An optional Google One Tap {@link AuthPluginDeclaration} using the same Google client as
 * {@link socialAuthOptions}. It requires a configured client and creates no account.
 *
 * @category constructors
 */
export const googleOneTap = (google: O.Option<ProviderClient>): O.Option<AuthPluginDeclaration> =>
  O.map(google, (client) => {
    const plugin = oneTap({ clientId: client.clientId, disableSignUp: true })
    return { id: plugin.id, stores: PluginStores.Enum.Both, plugins: [plugin], disabledPaths: [] }
  })
