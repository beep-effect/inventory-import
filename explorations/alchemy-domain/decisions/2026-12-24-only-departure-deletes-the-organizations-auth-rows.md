---
type: Decision
title: "Only departure deletes the organization's auth rows directly"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Allow only these deletes"
  - "Keep the rule unchanged"
recommended: "Allow only these deletes"
answer: "Allow only these deletes"
governs:
  - packages/access/host/src/AccessDeparture.adapter.ts
  - packages/access/host/src/TrialDeparture.adapter.ts
  - packages/tooling/tool/cli/src/commands/Laws/AuthTableWrites.check.ts
  - packages/tooling/tool/cli/test/AuthTableWrites.test.ts
---

## How may the operator remove an organization's Better Auth rows?

Better Auth cannot join the product's D1 batch or remove all the scoped personal keys across
accounts in one operation. After the operator confirms the organization, the D1 and PostgreSQL
departure adapters may each delete its keys, memberships and organization directly. Count exactly
one delete of each of `apikey`, `member` and `organization` in each adapter. Foreign keys remove
the teams. Leave the rule unchanged everywhere else.

Each store must roll back its transaction on failure. Keep the write exclusion across retries
between stores. Prove isolation with a second organization and a shared account. Never delete a
sign-in account. Follow the [key decision](2026-12-24-delete-personal-keys-for-a-departing-organization.md)
when identifying a personal key.
