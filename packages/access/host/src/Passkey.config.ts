/**
 * WebAuthn credentials for one Inventory deployment. The server configuration supplies the relying party and origin.
 *
 * @packageDocumentation
 */

import { passkey } from "@better-auth/passkey"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

/**
 * Register a passkey only for a signed-in member. Require the authenticator to verify its user at registration
 * and sign-in. Each stage supplies its own exact HTTPS origin.
 *
 * @category constructors
 */
export const stagePasskeys = (site: URL): AuthPluginDeclaration => {
  const plugin = passkey({
    rpID: site.hostname,
    rpName: "Inventory",
    origin: site.origin,
    registration: { requireSession: true },
    authenticatorSelection: { userVerification: "required", residentKey: "required" }
  })
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Postgres,
    plugins: [plugin],
    disabledPaths: ["/passkey/update-passkey"]
  }
}
