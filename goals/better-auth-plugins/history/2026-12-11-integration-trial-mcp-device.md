---
type: History
title: "MCP and device authorization hosted checks (steps 15 and 16)"
description: "Hosted auth-integration.yml run 48741401651 proof for step 15 (trial-tokens and trial-mcp) and step 16 (trial-device), the authorize header fix landed in PR #1721 after run 48736198331, and verified teardown."
---

# MCP and device authorization hosted checks (steps 15 and 16)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`d3f63a8736a1d01f715df1877f13c964fd671db9`) in run [`48741401651`](https://github.com/beep-effect/inventory-import/actions/runs/48741401651), completing the hosted proof for Step 15 (`trial-tokens` and `trial-mcp`) and proving the approve, deny, second-use, and revocation flows of Device Authorization in Step 16 (`trial-device`, with the hosted expired-code check still open).

## Prior failure and fix

In run [`48736198331`](https://github.com/beep-effect/inventory-import/actions/runs/48736198331) on `af145b636d7aa7858a98c6b9167088bded54a42a` (`2026-12-11T07:25:27Z`–`07:31:32Z`), `trial-mcp` passed non-admin client registration refusal (`HTTP 403`) and reviewer client creation (`HTTP 201`), then failed with `Denied PKCE grant authorization did not return HTTP 302.`

- `apps/inventory/cli/src/commands/Auth/TrialSite.task.ts` (`send`) defaults headers to `{ origin, accept: "application/json", ...input.headers }`.
- `@better-auth/oauth-provider`'s `handleRedirect` returns HTTP `200` `{ redirect: true, url }` when the request's `Accept` header includes `application/json`, instead of issuing an HTTP `302` redirect to `/consent`.
- PR [#1721](https://github.com/beep-effect/inventory-import/pull/1721) (`d3f63a8736a1d01f715df1877f13c964fd671db9`) updated `apps/inventory/cli/src/commands/Auth/AuthTrialMcp.command.ts` (`authorizeAndConsent`) to pass `headers: { accept: "text/html" }` on `GET /api/auth/oauth2/authorize`, with a corresponding assertion in `apps/inventory/cli/test/TrialPlugins.test.ts`.

## Hosted run `48741401651`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `d3f63a8736a1d01f715df1877f13c964fd671db9`
- Job 1 ([`149834287409`](https://github.com/beep-effect/inventory-import/actions/runs/48741401651/job/149834287409)): `Verify trial provider accounts` — `success` (`08:03:13Z`–`08:03:45Z`)
- Job 2 ([`149834562250`](https://github.com/beep-effect/inventory-import/actions/runs/48741401651/job/149834562250)): `Apply the integration stage and run its plugin checks` — `success` (`08:03:48Z`–`08:15:15Z`)
- Job 3 ([`149840196528`](https://github.com/beep-effect/inventory-import/actions/runs/48741401651/job/149840196528)): `Remove the dedicated stage and verify its resource IDs` — `success` (`08:15:20Z`–`08:17:33Z`)

### Observed checks (steps 15 and 16)

1. **`bun run --silent beep app auth trial-tokens`** (step 15)
   - `Published 1 JWT key(s) at /api/auth/jwks (HTTP 200).`
   - `The session token route answered 404 to a signed-in member: tokens go to OAuth and MCP only.`
   - `The MCP authorization server names its token endpoint on https://inventory-website-auth-integration.elpresidank.workers.dev.`
2. **`bun run --silent beep app auth trial-mcp`** (step 15)
   - `Refused a non-admin OAuth client registration (HTTP 403).`
   - `Denied OAuth consent returned access_denied without a code.`
   - `Exchanged PKCE code for JWT and matched its signing key against /api/auth/jwks.`
   - `Verified /mcp list_items, tampered-token refusal (401) and consent revocation (403).`
   - `Verified removing Prairie member ends Prairie MCP access (403) while Northline stays open (200).`
3. **`bun run --silent beep app auth trial-device`** (step 16)
   - `Denied device authorization returned access_denied.`
   - `Refused device approval when no organization was open (HTTP 403).`
   - `Approved device code listed /mcp (200), refused reuse (invalid_grant) and respected revocation.`

Step 15 (`OAuth Provider`, `JWT`, and the read-only `MCP` client) now has hosted evidence for every check and moves to `done`. Per [the device-code expiry decision](../decisions/2026-12-11-credit-slow-test-for-device-code-expiry.md), `packages/access/host/test/DeviceGrant.slow.test.ts` is credited for expired device-code refusal alongside `trial-device`'s live proof (re-verified in [`48786302150`](https://github.com/beep-effect/inventory-import/actions/runs/48786302150)), and Step 16 stays `doing` while Client ID Metadata Document (CIMD) waits on [the CIMD transport decision](../../../decisions/2026-12-05-cimd-waits-for-a-worker-transport.md).

## Teardown readback

Job [`149840196528`](https://github.com/beep-effect/inventory-import/actions/runs/48741401651/job/149840196528) ran `alchemy destroy --stage auth-integration --yes` and `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intl5xcfw7cbsu4wygpgktf3ryu` — `Absent`
- D1 database: `e4dd2946-ca1f-4643-9fdb-70f80229fa5b` — `Absent`
- Hyperdrive: `9bd4d3b627a7496b8ab4667103760c4b` — `Absent`
- Neon project: `small-haze-77374122` (parent branch `br-proud-moon-awxggkrh`, child branch `br-billowing-forest-awkkpk79`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
