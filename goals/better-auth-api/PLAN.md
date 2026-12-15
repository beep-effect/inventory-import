---
type: Plan
title: "better-auth-api, plan"
description: "The driver on Alchemy's Better Auth with its api, the hook runtime, one step per access-host adapter port, the trial's update route reopened, then staging's move to PostgreSQL with one store."
---

# Plan

The [SPEC](SPEC.md) holds what done means, the adapter table and Benjamin's answers. Each step is schema first: the
schema of the endpoint's answer and refusal as the adapter reads them, then the `Context.Service` contract, then the
implementation.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The driver on Alchemy's instance: `BetterAuth.layer` builds `@alchemy.run/better-auth`'s `BetterAuth` over the model Worker's `Drizzle` Database Layer on the site's D1 (`migrate: false`), keeps `handle`, `endpoint`, `session`, `publicOrigin`, `mcpBearer`, the spans and the secret policy, and adds `api` passed through unchanged. `sessionsOnly` and the tests' stand-ins gain an `api` over Alchemy's `Memory` Database. The model Worker's `ModelSignIn` reuses it. | Nothing | done |
| 2 | The hook runtime: one `ManagedRuntime` per isolate holding the tracer, logger and settings; `hook` runs each Effect on it with the request's database provided at the boundary; hooks, `databaseHooks`, `sendEmail`-style callbacks, background tasks and the SDK logger move onto it, so `logContext` goes. | 1 | done |
| 3 | `ApiKeyItems`: `verifyOrganizationKey` takes the driver's typed `api.verifyApiKey`; the `KeyApi` schema and its decode go. | 1 | done |
| 4 | `PeopleStore`: `add` through `api.addMember`, `setRole` through `api.updateMemberRole` with the acting person's headers, each refusal read into the port's own; `PersonAdded` and `RoleChanged` lines from the organization after-hooks. `remove` stays ours, named. | 1, 2 | done |
| 5 | `GroupStore`: teams through `api.createTeam`, `updateTeam`, `removeTeam`, `addTeamMember` and `removeTeamMember`; defined roles through `api.createOrgRole`; their activity lines from the after-hooks. `grant` and `revoke` stay ours (`member.definedRole`). | 1, 2 | done |
| 6 | `MemberDirectory` and the reads of `PeopleStore` and `GroupStore`: through Better Auth's adapter on the same Database. | 1 | done |
| 7 | `DirectoryHandoff`: follows `PeopleStore`'s port; `relinkRemoved` and `directoryLink` stay ours, each named with its reason. | 4, 6 | done |
| 8 | `ReaderPreferences`: `language` declared as an additional user field and written through `api.updateUser` with the person's headers. | 1, 2 | done |
| 9 | The law that refuses a Drizzle or raw SQL write of Better Auth's tables in the access host outside the named exceptions. | 3–8 | done |
| 10 | The integration trial serves `/organization/update` again; `/organization/delete` stays off site-wide. Proved on the hosted integration stage with a receipt. | 4–9 | done |
| 11 | Apply better-auth-plugins step 20 on staging with the changes from pull request 1520 with one store and its route list no longer limited, stable identifiers read before and after, receipt and readback. | 10 | done [staging receipt](history/2026-12-15-staging-postgres.md) |
| 12 | Close the goal in its own pull request: SPEC `status: done`, Acceptance checked, the closing note. | 1–11 | done |

## Closing note

The site and model Worker use the Alchemy Better Auth driver. The access host calls its API and
adapter, with [the named exceptions](SPEC.md#decisions) for writes the application owns.
[Driver PR #1595](https://github.com/beep-effect/inventory-import/pull/1595) introduced the shared
database boundary. [The hosted hook tests](https://github.com/beep-effect/inventory-import/actions/runs/48632122020)
recorded `BetterAuth.testHook` spans under the request parent and checked that each request saw its own
database. The isolate can share its tracer and settings while each request supplies its database.
[The write law](https://github.com/beep-effect/inventory-import/actions/runs/48706835916) checks the
access host for new direct writes.

The [schema and plugin checks](../better-auth-plugins/history/2026-12-11-integration-trial-baseline-receipts.md)
and [hosted organization checks](history/2026-12-11-integration-trial-organization-update.md) cover
the shared composition, organization updates and the deletion refusal.

[Staging moved to PostgreSQL](history/2026-12-15-staging-postgres.md) in
[PR #1932](https://github.com/beep-effect/inventory-import/pull/1932), merged as `ed47fc9d46`.
Both Workers use one uncached Hyperdrive. The [roster decision](../better-auth-plugins/decisions/2026-12-14-staging-postgres-keeps-d1-member-roster-and-reopens-non-creating-routes.md)
keeps member reads and writes on D1 because inventory records reference those rows. The
[member ownership decision](../../explorations/alchemy-domain/decisions/2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md)
governs the transition to model-owned membership. The copy preserved all 59 row identities across
23 tables. Comparing them after binding both Workers and before sign-in kept new sessions out of
the migration evidence.

On December 15 at 20:24 UTC I read back `STAGING_DEPLOY_ENABLED=true` in GitHub's main-only staging
environment. The flag was absent at repository and organization scope. The [CPU verification](../consoles-as-code/history/2026-12-15-staging-paid.md)
covers the restored tenants. Activation left production and legacy staging intact. The docs hostname
remains unset so staging deploys use `workers.dev` without DNS changes.
