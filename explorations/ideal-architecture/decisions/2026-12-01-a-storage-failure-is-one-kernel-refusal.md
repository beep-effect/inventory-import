---
type: Decision
title: "A storage failure is one refusal in the kernel, StorageUnavailable, and the session check answers it too"
date: 2026-12-01
state: answered
governs:
  - apps/inventory/test/server/StorageRefused.slow.test.ts
  - packages/access/host/src/internal/storage.ts
  - packages/kernel/src/Storage.errors.ts#StorageUnavailable
  - packages/catalog/host/src/internal/storage.ts
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) makes a storage failure a typed failure the screen
words through `sayError` ([decision](2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md)).
`access/host` holds 16 such places under the 13 store methods of `MemberDirectory`, `PeopleStore` and
`AuditTrailStore`, each `Effect<X>` with no error, and `catalog/host` holds 58 more. No typed storage failure existed.
Benjamin delegated these decisions to the orchestrator (night of 2026-12-01); the orchestrator chose the
recommendation each time. Benjamin can supersede them.

- Question: where does the refusal live?
- Answer: "One in the kernel (Recommended)". One `StorageUnavailable` in `@inventory/kernel` (503), saying whether a
  read or a write failed, declared by the ports, carried by the handlers, declared on each endpoint that reads or
  writes, and worded once in `sayError`. The catalog lane reuses it. The client change is that one `sayError` case:
  ui-grammar step 9 splits the file later.
- Rejected: a refusal per context (two shapes and two sentences for the same failure).

- Question: the per-request session check (Better Auth's session read and the member directory) can fail the same
  way. What does it answer?
- Answer: "Same refusal (Recommended)". `SessionLookup.verdictOf` declares `StorageUnavailable` beside
  `NotSignedIn`, and so do the `/api/v1` `Identity` middleware and both models' `Session` middlewares. In
  `catalog/domain` only `Session.middleware.ts`'s declared error changes (the orchestrator's word, given for this one
  line). `memberNow`, which catalog's guarded reads call, keeps its one place in the ledger for the catalog lane.
- Rejected: `NotSignedIn` with a cause "unreachable" (a storage outage said as a sign-in refusal); leaving the session
  check to the catalog lane.

- Where: `packages/kernel/src/Storage.errors.ts`, `SessionLookup.port.ts`, `Identity.middleware.ts`;
  `packages/access/{contract,domain,host}`; `packages/client/src/SayError.rules.ts`; `apps/model/src/Session.layer.ts`;
  `packages/usage/domain/src/Actor/Session.middleware.ts`, `packages/catalog/domain/src/Actor/Session.middleware.ts`.
  The words: [decision](../../../decisions/2026-12-01-when-the-records-cannot-be-reached-the-person-is-told-what-was-not-done.md).
- Reverse: a new decision moving the refusal into each context.
