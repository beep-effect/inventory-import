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
| 7 | `DirectoryHandoff`: `memberAlreadyRemoved` and `directoryActor` read through `BetterAuth.adapter` / `MemberDirectory`, `closeMembership` follows `PeopleStore`; `relinkRemoved`, `grantDirectoryViewer` and `directoryLink` stay ours, each named with its reason. | 4, 6 | done |
| 8 | `ReaderPreferences`: `language` declared as an additional user field and written through `api.updateUser` with the person's headers. | 1, 2 | todo |
| 9 | The law that refuses a Drizzle or raw SQL write of Better Auth's tables in the access host outside the named exceptions. | 3–8 | todo |
| 10 | The integration trial serves `/organization/update` again; `/organization/delete` stays off site-wide. Proved on the hosted integration stage with a receipt. | 4–9 | todo |
| 11 | better-auth-plugins step 20 unblocked: the staging apply of pull request 1520 with one store and its route list no longer limited, stable identifiers read before and after, receipt and readback. | 10 | todo |
| 12 | Close the goal in its own pull request: SPEC `status: done`, Acceptance checked, the closing note. | 1–11 | todo |

## Current blocker

None. Benjamin answered every question of the SPEC on 2026-12-09; step 1 can start.
