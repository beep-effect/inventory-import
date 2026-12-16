---
type: Decision
title: "The access host's server-side auth operations go through Better Auth's api, in a new goal, and step 20 waits for it"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "New goal now; hold step 20"
  - "Pause the goal, port first"
  - "Port after the goal closes"
recommended: "New goal now; hold step 20"
answer: "New goal now; hold step 20"
decides: goals/better-auth-plugins#20
---

# The access host's server-side auth operations go through Better Auth's api

**Question.** `@inventory/access-host` writes Better Auth's own tables with hand-written Drizzle (about 1,700 lines
across `PeopleStore`, `GroupStore`, `MemberDirectory`, `DirectoryHandoff` and `ApiKeyItems`) because the site's
`BetterAuth` service never exposes `auth.api`. That is why the integration trial closes routes and why staging on
PostgreSQL was limited to the integration route list. When are those operations ported to Better Auth's `api`, and
what happens to better-auth-plugins meanwhile?

**Answer.** I chose "New goal now; hold step 20"; the agent recommended the same. A new goal,
[better-auth-api](../../../goals/better-auth-api/SPEC.md), ports the access host's server-side operations to Better
Auth's `api`. better-auth-plugins carries on and still closes on its HTTP proofs. Its step 20, the staging apply
built on the branch `better-auth-plugins/staging-postgres`
([pull request 1520](https://github.com/beep-effect/inventory-import/pull/1520)), waits for the port, so staging
moves to PostgreSQL with one store. The "integration route list" limit recorded that same day on that branch
(`goals/better-auth-plugins/decisions/2026-12-09-staging-on-postgres-serves-the-integration-routes.md`) ends with the
port.

**Rationale.** Rejected: "Pause the goal, port first" stops every plugin proof that does not touch the hand-written
writes, which is most of them. "Port after the goal closes" would rehearse staging's cutover on two stores that can
split, and then rehearse it again. The agent recommended the new goal now because the port and the plugin proofs touch
different files, and only step 20 depends on the port.

**Reverse.** Record a new decision that lets step 20 apply with the integration route list, and drop or park
better-auth-api.
