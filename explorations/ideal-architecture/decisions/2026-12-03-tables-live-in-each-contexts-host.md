---
type: Decision
title: "Drizzle tables live in each context's host"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts#tablesOnly
  - packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts
  - packages/tooling/tool/cli/test/Boundaries.test.ts
  - packages/tooling/tool/cli/test/Kinds.test.ts
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). One D1 database serves both contexts. Of the 65 foreign
keys in the migrations, 26 point at `organization` and 15 at `member`, both access's. The boundaries law forbids one
host importing another. He was asked by dialog, with the recommended option first, and chose it.

- Question: where do the Drizzle table definitions live?
- Answer: "Each context's host (Recommended)". Catalog's tables in `catalog-host`, access's and Better Auth's in
  `access-host`. The boundaries law gains one narrow exception: a host may import another context's `.table.ts`
  files, and nothing else of that host, so a foreign key across contexts is typed.
- Rationale: SQL stays only in a host, and the law changes as little as it can. Rejected: "one database package" (a
  new package family, tables leave their context) and "a tables package per context" (a fifth layer).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move the table files to one package and drop the exception.
