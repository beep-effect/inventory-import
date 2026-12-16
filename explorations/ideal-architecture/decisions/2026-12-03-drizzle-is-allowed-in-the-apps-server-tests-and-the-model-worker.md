---
type: Decision
title: "drizzle is allowed in the app's server tests and the model Worker"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts#drizzleAppPlaces
  - packages/tooling/tool/cli/test/Boundaries.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md), step 3
([history](../../../goals/drizzle/history/2026-12-03-step-3-kind.md)). [The Drizzle
law](2026-12-03-a-law-keeps-drizzle-out-of-contract-domain-kernel-and-web.md) let an app import Drizzle only in its
`src/server/`, `cli/` and `drizzle.config.ts`. Step 8's parity test lives in `apps/inventory/test/server/` and reads
each table's columns, and step 9 imports `@alchemy.run/better-auth/Drizzle` in `apps/model/src/`, which has neither
folder. He was asked by dialog, as a question with more than one answer, and picked both places.

- Question: which extra places may import Drizzle?
- Answer: "apps/inventory/test/server" and "all of apps/model/src". The first may also import a host's `.table.ts`
  and `.relations.ts` files; so may the second, since the app reads a host's tables wherever it may import Drizzle.
  Nothing wider: the rest of `apps/inventory/test`, `apps/inventory/src/web`, `apps/model/test` and another app's
  `test/server/` stay refused.
- Rationale: the parity test needs each table, and the model Worker has no browser code.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md), step 3 (`drizzleAppPlaces` in `laws boundaries`, with
  tests for each place and its refused neighbours).
- Reverse: drop `drizzleAppPlaces`; step 8's parity test and step 9's layer then move under `src/server/`.
