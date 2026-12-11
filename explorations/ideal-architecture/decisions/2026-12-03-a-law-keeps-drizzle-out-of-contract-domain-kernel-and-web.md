---
type: Decision
title: "a law keeps drizzle out of contract, domain, kernel and web"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts#drizzlePackages
  - packages/tooling/tool/cli/test/Boundaries.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). The boundaries law checks only that a third-party import is declared. He was asked by dialog, with the recommended option
first, and chose it.

- Question: should a law keep `drizzle-orm` out of contract, domain, kernel and web packages?
- Answer: "Yes, a law (Recommended)". `bun run check` refuses `drizzle-orm` or `drizzle-kit` anywhere but `@beep/d1`, `@beep/better-auth`, the hosts, the app's server and CLI, and `drizzle.config.ts`. It starts at zero.
- Rationale: one table import in a contract would ship sqlite-core to the browser. Rejected: "no law; review holds it".
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: drop the law's row.

Widened 2026-12-03: `apps/inventory/test/server/` and `apps/model/src/` may import Drizzle and a host's tables too
([drizzle is allowed in the app's server tests and the model Worker](2026-12-03-drizzle-is-allowed-in-the-apps-server-tests-and-the-model-worker.md)).
