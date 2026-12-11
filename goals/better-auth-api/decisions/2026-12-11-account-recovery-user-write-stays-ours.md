---
type: Decision
title: "AccountRecovery keeps its atomic raw SQL user write as a named exception"
date: 2026-12-11
state: answered
chose: orchestrator
asked: delegated
options:
  - "List recoveryActivity as an exception"
  - "Narrow the law to adapters"
  - "Move reset onto Better Auth"
recommended: "List recoveryActivity as an exception"
answer: "List recoveryActivity as an exception"
decides: goals/better-auth-api#9
governs:
  - packages/access/host/src/internal/recoveryActivity.ts
  - packages/tooling/tool/cli/src/commands/Laws/AuthTableWrites.check.ts
  - packages/tooling/tool/cli/test/AuthTableWrites.test.ts
---

# AccountRecovery keeps its atomic raw SQL user write as a named exception

**Question.** Auditing `packages/access/host/src/` for `auth-table-writes:check` found five writes to Better Auth's
seven tables (`user`, `member`, `organization`, `team`, `teamMember`, `organizationRole`, `apikey`): four already
named in the [SPEC](../SPEC.md) (`PeopleStore.adapter.ts` 1, `GroupStore.adapter.ts` 1, `DirectoryHandoff.adapter.ts`
2) plus one raw PostgreSQL `UPDATE "user" SET "twoFactorEnabled"=false` inside `AccountRecovery.reset`
(`packages/access/host/src/internal/recoveryActivity.ts`). How should `auth-table-writes:check` treat it?

**Answer.** The orchestrator, to whom Benjamin delegated decisions while he is away, chose the recommendation:
"List recoveryActivity as an exception".

**Rationale.** Better Auth's two-factor plugin has no operator-initiated passwordless recovery endpoint.
`AccountRecovery.reset` executes one PostgreSQL CTE that atomically verifies operator authority, checks the
idempotency key (`operationId`), deletes the verified `twoFactor` row, clears `user.twoFactorEnabled`, revokes all
sessions and pending 2FA/trust-device challenges, and inserts the `accountRecovery` record. Listing
`packages/access/host/src/internal/recoveryActivity.ts` (`places: 1`) as a named exception keeps `auth-table-writes:check`
scoped to all of `packages/access/host/src/` with exact place counts (`PeopleStore.adapter.ts` 1,
`GroupStore.adapter.ts` 1, `DirectoryHandoff.adapter.ts` 2, `internal/recoveryActivity.ts` 1), holding the SPEC's
acceptance criterion. Rejected: narrowing the law to `*.adapter.ts` (leaves `src/internal/` and `*.config.ts`
unguarded); moving `resetAuthenticator` onto Better Auth (breaks the single-statement atomic security and idempotency
invariant and touches `better-auth-plugins` behavior).

**Reverse.** A new decision if Better Auth gains an atomic operator-initiated two-factor recovery API that preserves
the idempotency and revocation guarantees.
