---
type: History
title: "The integration trial's organization update receipt"
description: "Hosted integration stage proof for better-auth-api step 10: /organization/update works on PostgreSQL, non-admins get 403, /organization/delete stays 404, and the stage tears down cleanly."
---

# The integration trial's organization update receipt

[Step 10](../PLAN.md) of [better-auth-api](../SPEC.md) implements
[the decision to reopen `/organization/update` on the trial site only](../decisions/2026-12-09-the-trial-reopens-organization-update-only.md)
while keeping `/organization/delete` closed site-wide, and verifies the route end to end against a live hosted
integration deployment backed by Cloudflare Workers, Hyperdrive, Neon PostgreSQL and D1.

## Code changes landed

1. **PR #1717** (`f1c61b4b4c0b5d3141a212c3c915bb7e6b7c4967`): reopened `POST /api/auth/organization/update` in
   `packages/access/host/src/TrialSignIn.route.ts` with `/api/auth/organization/delete` kept closed, and added
   `bun run beep app auth trial-organization` plus unit coverage in `TrialOrganization.slow.test.ts` and
   `TrialPlugins.test.ts`.
2. **PR #1718** (`d415fa6c8125b699d5cc7522030666c18907066b`): updated `AuthTrialOrganization.command.ts` (and its mock
   sequence in `TrialPlugins.test.ts`) so the non-admin refusal check switches Dana's impersonated session to Northline
   (`org_northline`) and passes `body: {}` to `POST /api/auth/admin/stop-impersonating`.

## First hosted run (`48717359885`)

On `f1c61b4b4c0b5d3141a212c3c915bb7e6b7c4967`, hosted run
[`48717359885`](https://github.com/beep-effect/inventory-import/actions/runs/48717359885) renamed Prairie to
`Prairie Updated` and read it back via `get-full-organization`, `organization/list` and `/api/v1/identity/session`,
then failed at `Selecting Prairie as Dana did not return HTTP 200.` because `trial-directory` runs earlier in
`.github/workflows/auth-integration.yml` and deprovisions Dana's Prairie SCIM membership while retaining Dana's active
`editor` membership in Northline (`mem_dana_northline`). Stage teardown (`149756748996`) completed cleanly. PR #1718
targeted Dana's active Northline membership instead.

## Passing hosted run (`48721145381`)

Dispatched `.github/workflows/auth-integration.yml` (`proof=plugin-checks`) on `main` commit
`d415fa6c8125b699d5cc7522030666c18907066b`:
[run 48721145381](https://github.com/beep-effect/inventory-import/actions/runs/48721145381) (created
`2026-12-11T05:30:14Z`, completed `2026-12-11T05:43:30Z`, conclusion `success`).

| Job | Job ID | Started (UTC) | Completed (UTC) | Conclusion |
| --- | --- | --- | --- | --- |
| Verify trial provider accounts | `149767606855` | `05:30:18Z` | `05:30:48Z` | `success` |
| Apply the integration stage and run its plugin checks | `149767842359` | `05:30:51Z` | `05:41:09Z` | `success` |
| Remove the dedicated stage and verify its resource IDs | `149772146109` | `05:41:13Z` | `05:43:30Z` | `success` |

### `trial-organization` checks (`05:34:13Z`–`05:34:17Z`)

1. Reviewer (`usr_reviewer`, Prairie owner) selected `org_prairie`, verified starting name `Prairie` via
   `/api/v1/identity/session`, renamed Prairie via `POST /api/auth/organization/update`, and read back `Prairie Updated`
   across `/api/auth/organization/get-full-organization`, `/api/auth/organization/list` (alongside `Northline`) and
   `/api/v1/identity/session`.
2. Operator (`operator@inventory-trial.invalid`) impersonated Dana (`usr_dana`), selected `org_northline` (Dana's active
   `editor` membership kept after `trial-directory`), sent `POST /api/auth/organization/update`, and received HTTP `403`
   with `YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION`, then stopped impersonating.
3. Reviewer sent `POST /api/auth/organization/delete` for `org_prairie` and received HTTP `404`.
4. Reviewer restored Prairie's name to `Prairie` and verified the restored name in `/api/v1/identity/session`.

All sibling checks in job `149767842359` also passed in the same deployment: challenge enforcement on password/email-code
routes, Entra OIDC/SAML provider registration (step 13), SCIM directory lifecycle (step 14), reference docs and
`/api/v1/identity/session` `lastLoginMethod` (step 2), JWT key set and MCP metadata (step 15), Prairie organization API
key create/verify/remove (step 17), admin impersonation checks (step 12), passkey registration/sign-in/removal (step 8) and
Resend email-code redeem/reuse/expiry (step 7).

### Teardown (`05:41:13Z`–`05:43:30Z`)

`trial-removed` confirmed deletion of both Workers (`inventory-website-auth-integration` and its model Worker), D1
database, Hyperdrive config, both Neon branches and the temporary Neon project (`2026-12-11T05:43:28Z`).
