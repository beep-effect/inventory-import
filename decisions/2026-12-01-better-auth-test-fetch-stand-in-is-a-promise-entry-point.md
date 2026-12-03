---
type: Decision
title: "Better Auth's test fetch stand-in is a promise entry point"
date: 2026-12-01
state: answered
---

**Decision:** The test that proves an abandoned organization switch does not complete needs a fetch that stays
unanswered until its request is aborted, so the switch can be interrupted mid-request. Better Auth's client calls a
fetch and awaits the Promise it returns, and `promises:check` refuses every way to write one (`new Promise`, `.then`, a
Node timer, an Effect run as a Promise) outside the files `promiseEntryPoints` names. List the test's fetch stand-in,
`packages/drivers/better-auth/test/support/Fetch.fixture.ts`, as an entry point, or ship the fix without the test?

**Answer:** List it, as "the test's fetch stand-in, which Better Auth's client calls and awaits". The stand-in holds
only what the test needs: a fetch that never answers and honours the signal it is sent.

Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose to list the test's
fetch stand-in as a promise entry point, the recommendation.

**Why:** Without it, the switch's fix (`setActiveOrganization` passes its interrupt's signal to Better Auth) would ship
untested. Precedent: `packages/client/test/support/Fetch.fixture.ts` ("the test's fetch stand-in, which the browser
HTTP client calls and awaits") and `packages/catalog/web/test/support/webLocks.adapter.ts` ("the test's Web Locks
stand-in") are listed the same way.

**Where:** `promiseEntryPoints` in `packages/tooling/tool/cli/src/commands/Laws/Promises.check.ts`.
