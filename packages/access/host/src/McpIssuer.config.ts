/**
 * The OAuth provider and JWT plugins Better Auth 1.7.29 composes for an MCP client or a device. `mcp()` is the
 * provider: a separate `oauthProvider()` would register the same routes twice. It grants the scopes
 * {@link McpScope} lists: reading items, proposing to the knowledge model and reading it; none of them rules on
 * a proposal. The JWT plugin signs the access tokens and publishes the key set. Its session-token route stays
 * closed, so a browser session cannot be exchanged for a token.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { mcp } from "@better-auth/mcp"
import { jwt } from "better-auth/plugins"

import { loopbackIssuer } from "@beep/better-auth/BetterAuth"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { deviceGrantPlugins } from "./DeviceGrant.config.ts"
import { mcpRegistration } from "./McpRegistration.config.ts"
import { McpScope } from "./McpScopes.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * The {@link McpScope} that reads the items of the consenting member's organization, and nothing else.
 *
 * @category constants
 */
export const itemsReadScope = McpScope.Enum["items:read"]

class McpIssuerOrigin extends S.Opaque<McpIssuerOrigin, { readonly brand: unique symbol }>()(
  S.Struct({
    issuer: S.String.pipe(
      S.withConstructorDefault(Effect.succeed(loopbackIssuer)),
      S.annotateKey({ description: "The origin that signs MCP tokens; the loopback issuer when none is configured" })
    )
  }).pipe($I.annotate("McpIssuerOrigin", { description: "The origin that signs MCP access tokens" }))
) {}

/**
 * The origin that signs MCP tokens: the configured public origin, or {@link loopbackIssuer} when none is set.
 *
 * @category getters
 */
export const mcpIssuer = (origin: O.Option<string>): string =>
  McpIssuerOrigin.make(R.getSomes({ issuer: origin })).issuer

/**
 * Appends `/mcp` to the origin from {@link mcpIssuer}. {@link oauthAndMcp} binds access tokens to this resource.
 *
 * @category getters
 */
export const mcpResourceOf = (issuer: string): string => `${issuer}/mcp`

/**
 * The path of the consent screen, relative to the site origin.
 * {@link oauthAndMcp} uses this path for both the MCP consent page and the post-login page.
 *
 * @category constants
 */
export const consentPath = "/consent"

/**
 * One {@link AuthPluginDeclaration} for JWT and MCP, sharing the origin selected by {@link mcpIssuer}. The
 * consent is stored against the session's active organization, and that id is a claim on the access token
 * (`organization_id`). The session `/token` route is closed. The plugin list includes {@link mcpRegistration}
 * and the device grant flow from {@link deviceGrantPlugins}.
 *
 * @category constructors
 */
export const oauthAndMcp = (issuer: string): AuthPluginDeclaration => {
  const resource = mcpResourceOf(issuer)
  const signing = jwt({
    disableSettingJwtHeader: true,
    jwt: { issuer }
  })
  const provider = mcp({
    loginPage: "/",
    consentPage: consentPath,
    resource,
    scopes: [...McpScope.literals],
    refreshTokenReuseInterval: 0,
    postLogin: {
      page: consentPath,
      shouldRedirect: () => false,
      // Better Auth stores the consent against the text it is handed, or against nothing for no active organization.
      consentReferenceId: ({ session }) => {
        const organizationId = session.activeOrganizationId
        return P.isString(organizationId) && Str.isNonEmpty(organizationId) ? organizationId : undefined
      }
    },
    customAccessTokenClaims: ({ user, referenceId }) => ({
      ...(typeof referenceId === "string" ? { organization_id: referenceId } : {}),
      ...(typeof user?.email === "string" ? { email: user.email } : {})
    })
  })
  return {
    id: "mcp",
    stores: PluginStores.Enum.Both,
    plugins: [signing, provider, mcpRegistration, ...deviceGrantPlugins({ scopes: McpScope.literals, resource })],
    disabledPaths: ["/token", "/device/token"]
  }
}
