---
type: Research
title: "Which clients need an issuer, and how both API contracts can be browsed"
description: "The pinned OAuth, MCP, JWT and device contracts, the application middleware they meet and a local comparison of the two generated OpenAPI documents."
---

# Clients and contracts

## Who signs in to whom

Google, Microsoft and customer OIDC or SAML connections sign people **into Inventory**. Google One Tap is another entry to the Google account flow. None of those requires Inventory to issue JWTs to its own browser. Inventory's site and private model Worker already read the signed session and resolve the member against the active organization. Authentication on those paths includes current membership, the page-member check and the agent's role ceiling. [Inventory sign-in](../../../docs/auth.md) · [Google](https://better-auth.com/docs/authentication/google) · [Microsoft](https://better-auth.com/docs/authentication/microsoft) · [JWT](https://better-auth.com/docs/plugins/jwt)

Issuing a token **from Inventory** answers a different question. An MCP host could ask to list an organization's items after a member consents. A CLI could obtain the same kind of scoped grant after its operator approves a device code. An unattended integration needs an explicit owner, resource and permission set. An API key, a single-use session handoff and an agent credential have different lifetimes and revocation semantics. None alone tells Catalog which current membership authorized a write. Which clients and actions ship is a product decision. [OAuth Provider](https://better-auth.com/docs/plugins/oauth-provider) · [MCP](https://better-auth.com/docs/plugins/mcp) · [Device Authorization](https://better-auth.com/docs/plugins/device-authorization) · [One-Time Token](https://better-auth.com/docs/plugins/one-time-token)

**Recommended JWT decision.** Keep browser and model sessions as they are. Introduce signing keys and JWKS when the first approved OAuth/MCP resource needs them. In the 1.7.29 MCP composition, `mcp()` supplies the OAuth provider. Add the JWT plugin once, suppress `set-auth-jwt` and add the session `/token` route to the existing disabled paths. Keep the provider's `/oauth2/token` exchange. Restrict the initial client roster and request audience and scopes explicitly. Mount the advertised discovery routes at the paths generated for the actual issuer, including its `/api/auth` base. The standalone device plugin normally returns a session credential. Use the documented provider integration for a scoped device grant. [Pinned MCP composition](https://github.com/better-auth/better-auth/blob/v1.7.29/docs/content/docs/plugins/mcp.mdx) · [Provider configuration](https://github.com/better-auth/better-auth/blob/v1.7.29/docs/content/docs/plugins/oauth-provider/index.mdx)

A resource verifies the expected token kind, signature, issuer, resource audience, expiry and scope, and resolves the current grant and membership for the operation. Tenant choice comes from that binding. An organization member removed while a token still verifies must lose the corresponding access. Before offering a machine write, prove attribution to its actual actor with the existing member foreign keys. First-party API keys need quotas and disclosure/revocation controls. Existing in-process agents continue to act for the current member. CIMD additionally needs a Workers-compatible pinned-address transport or a suitably isolated transport service. Enabling a general-purpose metadata fetch does not satisfy its contract. [CIMD](https://better-auth.com/docs/plugins/cimd) · [Current actor and agents](../../../docs/auth.md)

## One place to browse the API

The current viewer is Effect's bundled **Scalar**, at `/api/v1/docs` in development. The Effect document is `/api/v1/openapi.json` in both builds. The viewer has a route-specific CSP that hashes inline scripts and limits browser requests to the same origin. Better Auth's default reference page would introduce a separate CDN script. Its generator is usable on its own. [Contract and routes](../../../apps/inventory/src/api/v1/Api.contract.ts) · [Scalar setup](../../../apps/inventory/src/server/App.layer.ts) · [Reference CSP](../../../apps/inventory/src/server/Security.rules.ts) · [Better Auth OpenAPI](https://better-auth.com/docs/plugins/open-api)

**Local proof on 2026-12-03.** Built Better Auth from Inventory's `authOptions` and its existing test choices on an in-memory Bun SQLite database. Applied the pinned planner's migrations to this empty fixture and appended `openAPI({ disableDefaultReference: true })`. Sent GET requests through the actual Better Auth handler. Compared the results with `OpenApi.fromApi(Api)` from this checkout.

| Observed | Result |
| --- | --- |
| Effect document | OpenAPI 3.1.0, 30 path entries |
| Better Auth generator | HTTP 200, OpenAPI 3.1.1, 48 path entries |
| Auth base | Server URL `https://inventory.example/api/auth` plus relative path `/sign-in/email` |
| Visibility | Disabled `/update-user` absent from paths. Auth HTML `/reference` returned 404. |
| Name collision | Both generators define a schema called `Member`. |
| Generated auth schemes | `apiKeyCookie` names that literal cookie and `bearerAuth` is advertised. Inventory's existing live contract uses the Inventory session cookie. |

**Suggested implementation.** Keep both original JSON contracts addressable and offer “Inventory API” and “Authentication” in the same development reference, preserving each document's own servers, references and examples. Review generated security metadata against each enabled route. A bare merge would overwrite `Member` and could send requests to the wrong base. The installed Effect helper embeds a single `content` document in its boot call. Verify a supported multi-source configuration with the **bundled** Scalar or adapt the app-local development renderer. Preserve the hash policy and development-only bundle gate. If consumers require one downloadable file, add a separate generated artifact with namespaced components, rewritten local references, normalized paths/servers and checked operation IDs and security requirements. [Existing document normalization](../../../apps/inventory/src/api/v1/Document.rules.ts) · [Upstream generator](https://github.com/better-auth/better-auth/blob/v1.7.29/packages/better-auth/src/plugins/open-api/generator.ts)

**Acceptance.** Resolve every local reference in both documents. Select each source in the browser and exercise a harmless documented operation under the right base. Keep production's HTML route closed. Inspect the generated schema under the actual staged configuration for disabled/test routes and cookie/bearer accuracy. The in-process proof covers document generation. Viewer rendering, production bundle size and deployed OAuth discovery remain implementation checks.
