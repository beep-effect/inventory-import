/**
 * Organization API keys from Better Auth's API key plugin. An organization admin creates and revokes a named key.
 * The key is stored hashed, returned once, and carries only the read of that organization's items. Requests made
 * with it are counted on the same window and maximum as the other authentication routes.
 *
 * Better Auth 1.7.29 ships this plugin. It does not ship Agent Auth: the tag's guide names `@better-auth/agent-auth`,
 * and that package is not among the tagged packages.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"

import { apiKey } from "@better-auth/api-key"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { sharedRateLimit } from "./AuthOptions.config.ts"

/**
 * The configuration id of the organization-owned keys.
 *
 * @category constants
 */
export const organizationKeyConfigId = "organization"

/**
 * The only permission an organization key carries.
 *
 * @category constants
 */
export const itemsReadPermission = { items: ["read"] } as const

/**
 * Organization API keys, on both stores.
 *
 * @category constructors
 */
export const organizationKeys: AuthPluginDeclaration = {
  id: "api-key",
  stores: PluginStores.Enum.Both,
  plugins: [
    apiKey({
      configId: organizationKeyConfigId,
      references: "organization",
      requireName: true,
      rateLimit: {
        enabled: true,
        timeWindow: Duration.toMillis(sharedRateLimit.window),
        maxRequests: sharedRateLimit.maximum
      },
      permissions: { defaultPermissions: itemsReadPermission }
    })
  ],
  disabledPaths: []
}
