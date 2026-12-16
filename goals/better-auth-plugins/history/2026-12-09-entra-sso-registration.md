---
type: History
title: "Prairie's Entra SSO providers on the integration stage"
description: "Step 13: `trial --sso` registers entra-oidc and entra-saml for Prairie through the SSO plugin, marks their domain verified on the integration stage alone, and reads back where each sign-in starts."
---

# Prairie's Entra SSO providers on the integration stage

On 2026-12-09 the integration workflow gained a step for step 13, after `trial --prepare` has seeded the
[hand-signed Entra member](../decisions/2026-12-09-the-entra-proof-signs-in-as-benjamin.md). It runs
`bun run beep app auth trial --sso`. The workflow runs only from `main`, so the step has not run against a deployed
stage yet.

## What the step does

1. It verifies the stage as `trial` always does: the pinned site, both Workers' bindings, and the Neon trial branch
   behind Hyperdrive.
2. It reads five settings from the `auth-integration` environment's secrets, passed in that step's `env:` only:
   `AUTH_INTEGRATION_ENTRA_TENANT_ID`, `AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_ID`,
   `AUTH_INTEGRATION_ENTRA_OIDC_CLIENT_SECRET`, `AUTH_INTEGRATION_ENTRA_SAML_METADATA_URL` and
   `AUTH_INTEGRATION_ENTRA_DOMAIN`. Each is checked: the tenant and client are UUIDs, the metadata address is on
   `login.microsoftonline.com`, and the domain is a lower-case host name. A bad setting is named by its variable.
   No value is printed or put in a failure.
3. It refuses any origin other than the integration stage's pinned host (`IntegrationHost`). The Prairie admin
   (the seeded reviewer) signs in and lists `/api/auth/sso/providers`.
4. It registers each provider that is not listed yet through `POST /api/auth/sso/register`, with
   `organizationId: org_prairie`. A provider that is already listed is reported as "already registered" and is not
   sent again.
   - `entra-oidc`: issuer `https://login.microsoftonline.com/<tenant>/v2.0`, Entra's published v2.0 endpoints (`authorize`,
     `token`, `discovery/v2.0/keys`, and `https://graph.microsoft.com/oidc/userinfo`) with `skipDiscovery: true` (since
     the SSO plugin fetches discovery documents only from trusted origins, and the site trusts its own origin alone),
     the client id and secret, and PKCE. The plugin derives the callback `/api/auth/sso/callback/entra-oidc`.
   - `entra-saml`: the IdP metadata XML read from the metadata address. That read is refused above the plugin's
     100 KiB limit. The body also sets the IdP issuer `https://sts.windows.net/<tenant>/`, the entry point
     `https://login.microsoftonline.com/<tenant>/saml2`, and the SP entity id
     `<origin>/api/auth/sso/saml2/sp/metadata?providerId=entra-saml`. It requires signed assertions and reads the
     address from `http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress`. The plugin derives the ACS
     `<origin>/api/auth/sso/saml2/sp/acs/entra-saml`. Entra's NameID (the UPN) becomes the account's subject.
5. It marks the domain verified on the trial branch the run verified:
   `UPDATE "ssoProvider" SET "domainVerified"=true` for the two providers, for Prairie, for that domain. It then
   requires both rows to be read back as verified. Domain verification by TXT record needs a DNS record on a live
   domain, which this goal may not create (SPEC, Non-goals). That is why the mark is made in the store, and only on
   this stage.
6. It prints two checks. The stage serves `entra-saml`'s SP metadata with that entity id and that ACS. A started
   `/api/auth/sign-in/sso` for each provider sends the browser to `login.microsoftonline.com`.

The body shapes were checked against `@better-auth/sso` 1.7.30's installed source (`registerSSOProviderBodySchema`,
`createSP`, the sign-in route's domain check), the version the lockfile pins.

## What is left for a person

Benjamin's own sign-in, by hand, once through each provider. This step does not sign anyone in. The SPEC rows
"SSO with OIDC" and "SSO with SAML" stay open until those receipts exist. The same goes for the replayed-assertion
refusal and the Prairie and Northline removal proof repeated with SSO.

## Tests

`apps/inventory/cli/test/TrialSso.test.ts` uses fake values only. It covers both register bodies, the second run
that registers nothing, the store mark that falls short, a sign-in that does not start at Microsoft, a malformed
setting named by its variable, and a site that is not the integration stage, which is refused before any request.
