/**
 * Organization SSO on the PostgreSQL authentication store: an organization admin registers an OIDC or SAML provider,
 * and sign-in waits until that provider's domain is verified.
 *
 * **Details**
 *
 * The plugin does not create a membership. A first sign-in opens an existing membership of that organization, which
 * `ssoSession` checks. An identity provider's client secret is the value the admin registers on the provider, not a
 * stage setting.
 *
 * @packageDocumentation
 */

import { sso } from "@better-auth/sso"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

const providers = sso({
  domainVerification: { enabled: true },
  organizationProvisioning: { disabled: true },
  saml: { allowIdpInitiated: false }
})

/**
 * OIDC and SAML for an organization. Registration, domain verification and the callbacks need the PostgreSQL store
 * ({@link PluginStores}): the site's D1 construction does not serve them.
 *
 * @category constants
 */
export const organizationSso: AuthPluginDeclaration = {
  id: providers.id,
  stores: PluginStores.Enum.Postgres,
  plugins: [providers],
  disabledPaths: []
}
