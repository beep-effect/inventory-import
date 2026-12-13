---
type: History
title: "Teams, team permissions, and defined roles hosted check (step 11)"
description: "Hosted auth-integration.yml run 48764208761 proof for step 11 (trial-groups), the peopleEndpoints request-scope and fixture fixes landed in PR #1725 after run 48755656899, and verified teardown."
---

# Teams, team permissions, and defined roles hosted check (step 11)

On 2026-12-11, `auth-integration.yml` (`proof=plugin-checks`) passed all three jobs on `main` (`9260631a4b0b0202a788d030b804efdaa8facdf0`) in run [`48764208761`](https://github.com/beep-effect/inventory-import/actions/runs/48764208761), completing the hosted proof for Step 11 (`Teams`, `Team Permissions`, and `Dynamic Access Control`) via `bun run --silent beep app auth trial-groups`.

## Prior implementation and fix

PR [#1723](https://github.com/beep-effect/inventory-import/pull/1723) (`7231acc066edfa17d65d274ba4b07521f8c43446`) added the `trial-groups` CLI verification, moved `definedRoleLimits` (`packages/access/host/src/DefinedRole.config.ts`) into `hooks.before` so `getSessionFromCtx` runs inside Better Auth's request state, and wired `trial-groups` into `auth-integration.yml`.

In the first live hosted run [`48755656899`](https://github.com/beep-effect/inventory-import/actions/runs/48755656899) on `7231acc066edfa17d65d274ba4b07521f8c43446` (`2026-12-11T09:36:21Z`–`09:45:40Z`), `trial-groups` refused non-admin team creation (`HTTP 403`) and created a Prairie team (`POST /api/v1/people/teams`, `HTTP 200`), then failed on the next request with `Renaming the Prairie team did not return HTTP 200.`

- `packages/access/host/src/Access.http.ts` (`peopleEndpoints`) captured the full layer-build context with `Effect.context()` instead of picking its services, overwriting each request's `Scope` with the isolate layer-build `Scope`. On Cloudflare Workers (`workerd`), `createTeam` memoized its Hyperdrive `pg.Pool` onto that isolate layer scope and left it unclosed, causing `renameTeam` in the next request to fail on request-pinned sockets.
- Prior steps in `auth-integration.yml` (`trial-directory` and `trial-mcp`) unlink `mem_dana` and remove `mem_mcp_prairie`, leaving `mem_reviewer` as the active linked Prairie member by Step 23.
- PR [#1725](https://github.com/beep-effect/inventory-import/pull/1725) (`9260631a4b0b0202a788d030b804efdaa8facdf0`) narrowed `peopleEndpoints` with `Context.pick(PeopleStore, GroupStore, SecureRandom.SecureRandom)`, added a fast regression test in `packages/access/host/test/PeopleEndpoints.test.ts`, switched the `trial-groups` Prairie team membership check to `mem_reviewer`, and reported `(got HTTP <status>)` on status mismatches in `TrialSite.task.ts`.

## Hosted run `48764208761`

- Workflow: `auth-integration.yml` (`proof=plugin-checks`) at revision `9260631a4b0b0202a788d030b804efdaa8facdf0`
- Job 1 ([`149911675336`](https://github.com/beep-effect/inventory-import/actions/runs/48764208761/job/149911675336)): `Verify trial provider accounts` — `success` (`10:30:10Z`–`10:30:44Z`)
- Job 2 ([`149912037021`](https://github.com/beep-effect/inventory-import/actions/runs/48764208761/job/149912037021)): `Apply the integration stage and run its plugin checks` — `success` (`10:30:48Z`–`10:45:12Z`)
- Job 3 ([`149919922995`](https://github.com/beep-effect/inventory-import/actions/runs/48764208761/job/149919922995)): `Remove the dedicated stage and verify its resource IDs` — `success` (`10:45:17Z`–`10:47:41Z`)

### Observed check (step 11)

**`bun run --silent beep app auth trial-groups`** (`10:36:32Z`–`10:38:16Z`)

- `Refused non-admin team creation on /api/v1/people/teams and /api/auth/organization/create-team (HTTP 403).`
- `Verified team create, rename, member add/remove, cross-organization refusal and delete.`
- `Verified defined role refusal, grant, Prairie restriction (DEFINED_ROLE_TEAM), Northline independence and revocation.`

Step 11 (`Teams`, `Team Permissions`, and `Dynamic Access Control`) now has hosted evidence for every check and moves to `done`.

## Teardown readback

Job [`149919922995`](https://github.com/beep-effect/inventory-import/actions/runs/48764208761/job/149919922995) ran `alchemy destroy --stage auth-integration --yes` and `bun run --silent beep app auth trial-removed` on Cloudflare account `29979135c6a99c5286187fac6a73f005` and Neon organization `org-floral-mode-51795665`:

- Site Worker: `inventory-website-auth-integration` (`inventory-website-auth-integration.elpresidank.workers.dev`) — `Absent`
- Model Worker: `inventory-modelworker-auth-intgin6xuqpssvjrwbnr7ti63qf` — `Absent`
- D1 database: `cd3c150e-ef73-48bc-be4f-f11a89b8e81b` — `Absent`
- Hyperdrive: `1794e01345e54885abb19acfe2f539ef` — `Absent`
- Neon project: `purple-fog-61142899` (parent branch `br-cool-hall-aq4dk577`, child branch `br-misty-truth-aqy2u3d2`) — `Absent`
- `Verified removal of both Workers, D1, Hyperdrive, both Neon branches and the project; the stage had no widget.`
