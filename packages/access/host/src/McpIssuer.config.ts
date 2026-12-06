/**
 * The OAuth provider and JWT plugins Better Auth 1.7.29 composes for a read-only MCP client. `mcp()` is the provider:
 * a separate `oauthProvider()` would register the same routes twice. The JWT plugin signs the access tokens and
 * publishes the key set. Its session-token route stays closed, so a browser session cannot be exchanged for a token.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { mcp } from "@better-auth/mcp"
import { jwt } from "better-auth/plugins"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { mcpRegistration } from "./McpRegistration.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * The issuer used when no public origin is configured. Loopback HTTP is the only non-HTTPS resource the MCP plugin
 * accepts, and it is the audience the development tokens carry.
 *
 * @category constants
 */
export const loopbackIssuer = "http://127.0.0.1"

/**
 * The one scope a registered MCP client may be granted: read the items of the consenting member's organization.
 *
 * @category constants
 */
export const itemsReadScope = "items:read"

class McpIssuerOrigin extends S.Opaque<McpIssuerOrigin, { readonly brand: unique symbol }>()(
  S.Struct({
    issuer: S.String.pipe(
      S.withConstructorDefault(Effect.succeed(loopbackIssuer)),
      S.annotateKey({ description: "The origin that signs MCP tokens; the loopback issuer when none is configured" })
    )
  }).pipe($I.annotate("McpIssuerOrigin", { description: "The origin that signs MCP access tokens" }))
) {}

/**
 * The reference a consent is stored against, written the way Better Auth reads it: the active organization's id, or
 * no reference when the session has no active organization.
 */
const ConsentReference = S.OptionFromUndefinedOr(S.String).pipe(
  $I.annotate("ConsentReference", { description: "The organization a consent is stored against, when there is one" })
)

const consentReferenceOf = S.encodeEffect(ConsentReference)

class ActiveOrganization extends S.Opaque<ActiveOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    activeOrganizationId: S.OptionFromOptionalNullOr(S.String).pipe(
      S.annotateKey({ description: "The session's active organization, when one is chosen" })
    )
  }).pipe($I.annotate("ActiveOrganization", { description: "The session field a consent is stored against" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/**
 * The origin that signs MCP tokens: the configured public origin, or the loopback issuer when none is set.
 *
 * @category getters
 */
export const mcpIssuer = (origin: O.Option<string>): string =>
  McpIssuerOrigin.make(R.getSomes({ issuer: origin })).issuer

/**
 * The protected resource identifier access tokens are bound to.
 *
 * @category getters
 */
export const mcpResourceOf = (issuer: string): string => `${issuer}/mcp`

/**
 * The path of the consent screen, relative to the site origin.
 *
 * @category constants
 */
export const consentPath = "/consent"

/**
 * JWT and MCP for one issuer. The consent is stored against the session's active organization, and that id is a claim
 * on the access token (`organization_id`). The session `/token` route is closed.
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
    scopes: [itemsReadScope],
    refreshTokenReuseInterval: 0,
    postLogin: {
      page: consentPath,
      shouldRedirect: () => false,
      consentReferenceId: ({ session }) =>
        ActiveOrganization.decodeUnknownOption(session).pipe(
          O.flatMap((row) => row.activeOrganizationId),
          O.filter(Str.isNonEmpty),
          consentReferenceOf,
          Effect.runPromise
        )
    },
    customAccessTokenClaims: ({ user, referenceId }) => ({
      ...(typeof referenceId === "string" ? { organization_id: referenceId } : {}),
      ...(typeof user?.email === "string" ? { email: user.email } : {})
    })
  })
  return {
    id: "mcp",
    stores: PluginStores.Enum.Both,
    plugins: [signing, provider, mcpRegistration],
    disabledPaths: ["/token"]
  }
}
