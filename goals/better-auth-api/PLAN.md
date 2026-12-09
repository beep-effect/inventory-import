---
type: Plan
title: "better-auth-api, plan"
description: "The driver on Alchemy's Better Auth with its api, one step per access-host adapter port, the trial's routes reopened, then staging's move to PostgreSQL with one store."
---

# Plan

The [SPEC](SPEC.md) holds what done means, the adapter table and the open questions. Each step is schema first: the
schema of the endpoint's answer and refusal as the adapter reads them, then the `Context.Service` contract, then the
implementation. A step that waits on an open question names it; the run asks Benjamin by dialog and carries on with
the steps no answer changes.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The driver on Alchemy's instance: `BetterAuth.layer` builds `@alchemy.run/better-auth`'s `BetterAuth` on the site's Database, keeps `handle`, `endpoint`, `session`, `publicOrigin`, `mcpBearer`, the spans and the secret policy, and adds `api` passed through unchanged. `sessionsOnly` and the tests' stand-ins gain an `api` over Alchemy's `Memory` Database. The model Worker's `ModelSignIn` reuses it. | Open question 1 | todo |
| 2 | `ApiKeyItems`: `verifyOrganizationKey` takes the driver's typed `api.verifyApiKey`; the `KeyApi` schema and its decode go. | 1 | todo |
| 3 | `PeopleStore`: `add` through `api.addMember`, `setRole` through `api.updateMemberRole`, each refusal read into the port's own. `remove` stays ours as open question 3 settles. | 1, open questions 2, 3 and 7 | todo |
| 4 | `GroupStore`: teams through `api.createTeam`, `updateTeam`, `removeTeam`, `addTeamMember` and `removeTeamMember`; defined roles through `api.createOrgRole` and `listOrgRoles`. `grant` and `revoke` stay ours (`member.definedRole`). | 1, open questions 2 and 7 | todo |
| 5 | `MemberDirectory` and the reads of `PeopleStore` and `GroupStore`: read from the store Better Auth writes. | 1, open question 5 | todo |
| 6 | `DirectoryHandoff`: follows `PeopleStore`'s port; `relinkRemoved` and `directoryLink` stay ours, each named with its reason. | 3, 5 | todo |
| 7 | `ReaderPreferences`: the language write as open question 6 settles. | 1, open question 6 | todo |
| 8 | The law that refuses a Drizzle or raw SQL write of Better Auth's tables in the access host outside the named exceptions. | 2–7 | todo |
| 9 | The integration trial serves `/organization/update` and `/organization/delete` again, proved on the hosted integration stage with a receipt. | 3–8, open question 4 | todo |
| 10 | better-auth-plugins step 20 unblocked: the staging apply of pull request 1520 with one store and its route list no longer limited, stable identifiers read before and after, receipt and readback. | 9 | todo |
| 11 | Close the goal in its own pull request: SPEC `status: done`, Acceptance checked, the closing note. | 1–10 | todo |

## Current blocker

Step 1 waits on open question 1, and steps 3 to 7 and 9 on questions 2 to 7 of the SPEC, all Benjamin's. Nothing is
built yet.
