---
type: Decision
title: "When the records cannot be reached, the person reads whether nothing was loaded or nothing was saved"
date: 2026-12-01
state: answered
---

**Decision:** Step 6 of reference-grade makes a storage failure (D1 failing under People, Activity, sign-in and every
request's session check) a typed refusal, `StorageUnavailable`
([decision](../explorations/ideal-architecture/decisions/2026-12-01-a-storage-failure-is-one-kernel-refusal.md)).
Today the person meets a bare 500, "Something went wrong on our side". What do they read, and how is it seen?

**Answer:** "Read vs write (Recommended)". The title is "The records could not be reached". A read that failed:

> Nothing could be loaded just now. Try again in a moment.

A write that failed:

> Nothing was saved. Try again in a moment.

The refusal carries which it was. A write here is one D1 batch (`PeopleStore`'s add, role change and removal, each
with its audit line), and only a failure of that batch is said as a write. When the batch went through and the read
that follows it fails, it is said as a read, so "Nothing was saved" is never said of a write that was stored. Every
request's session check answers the same refusal, said as a read. The walk: "Tests, not on screen (Recommended)".
Adapter tests with a failing database prove each store method refuses typed, an HTTP test proves the 503 and its
body, and a `sayError` test reads both sentences. The pull request says "not seen on screen", and the walk on
`bun run dev` checks that People, Activity and sign-in still work. Benjamin delegated this decision to the
orchestrator (night of 2026-12-01); the orchestrator chose the recommendation each time. Benjamin can supersede it.

**Why "Nothing was saved" is true:** Cloudflare's D1 reference for `batch()`
(<https://developers.cloudflare.com/d1/worker-api/d1-database/#batch>): "D1 runs the statements in order in one SQLite
transaction and commits them together." and "If a statement fails or D1 cannot commit the transaction, none of the
changes in the batch take effect." What is not covered: an answer lost after D1 committed (the Worker would see a
failure of a batch that was stored). The words would then be wrong; a second press finds the person already added, the
role already set or the member already gone, each said by its own refusal.

**Rejected:** one sentence for both ("so this was not done"); "It may not have gone through. Reload to see" for a
write (true in every case, vaguer for the person); a dev-only switch to fail the database for the walk.

**Where:** `packages/kernel/src/Storage.errors.ts`, `packages/client/src/SayError.rules.ts`,
`packages/access/host/src/*.adapter.ts`. On `main` at fd0779e4 (2026-12-01).
