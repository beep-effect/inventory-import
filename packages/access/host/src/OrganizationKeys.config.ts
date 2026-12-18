/**
 * Organization and personal API keys from Better Auth's API key plugin. An organization admin creates and
 * revokes a named key and picks its ceiling, viewer or editor. Any member creates a personal key that acts as
 * themselves. Both are stored hashed, returned once, and read items only. Requests made with either are counted
 * on the same window and maximum as the other authentication routes under {@link sharedRateLimit}.
 *
 * **Details**
 *
 * Better Auth 1.7.30 ships this API key plugin. Agent Auth lives alongside it in `AgentAuth.config.ts` on
 * `@better-auth/agent-auth` 0.6.2 for the PostgreSQL authentication store.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"

import { apiKey } from "@better-auth/api-key"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { sharedRateLimit } from "./AuthOptions.config.ts"

/**
 * The ID that {@link organizationKeys} assigns to the configuration for organization-owned keys.
 *
 * @category constants
 */
export const organizationKeyConfigId = "organization"

/**
 * The ID that {@link organizationKeys} assigns to the configuration for a member's personal keys.
 *
 * @category constants
 */
export const personalKeyConfigId = "personal"

/**
 * The only permission keys carry today. {@link organizationKeys} sets it by default for both key types.
 * An editor ceiling is stored and gains writes when a write route is named.
 *
 * @category constants
 */
export const itemsReadPermission = { items: ["read"] } as const

const rateLimit = {
  enabled: true,
  timeWindow: Duration.toMillis(sharedRateLimit.window),
  maxRequests: sharedRateLimit.maximum
}

/**
 * One {@link AuthPluginDeclaration} for organization and personal API keys on both stores selected by
 * {@link PluginStores}. The ceiling rules sit beside this list (`keyRules`).
 *
 * @category constructors
 */
export const organizationKeys: AuthPluginDeclaration = {
  id: "api-key",
  stores: PluginStores.Enum.Both,
  plugins: [
    apiKey([
      {
        configId: organizationKeyConfigId,
        references: "organization",
        requireName: true,
        enableMetadata: true,
        rateLimit,
        permissions: { defaultPermissions: itemsReadPermission }
      },
      {
        configId: personalKeyConfigId,
        references: "user",
        requireName: true,
        enableMetadata: true,
        rateLimit,
        permissions: { defaultPermissions: itemsReadPermission }
      }
    ])
  ],
  disabledPaths: []
}
