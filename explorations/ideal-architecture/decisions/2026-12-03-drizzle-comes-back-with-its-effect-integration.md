---
type: Decision
title: "Drizzle comes back, at v1 rc with its Effect integration"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Benjamin asked on 2026-12-03: "I want to start using
drizzle-orm ... we should use the v1 rc & its built in effect/sql integration" (`drizzle-orm/effect-core` and
`drizzle-orm/effect-d1`), with drizzle-kit for migrations and studio. This supersedes "D1 driver" of 2026-11-18 in
the frozen [DECISIONS.md](../DECISIONS.md), which removed Drizzle and wrote the way back: `./Drizzle` on `@beep/d1`
over `drizzle-orm/effect-d1`, writes still one atomic batch.

- Question: does Drizzle return, and at which version?
- Answer: yes, his request. `drizzle-orm` and `drizzle-kit` at the v1 release candidate, the reference checkout's
  `1.0.0-rc.6` unless a later round pins another; the Effect integration, not the Promise driver, for our own
  queries.
- Rationale: his words. The 2026-11-18 record removed it because nothing used it; it named this reverse path.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: remove the dependency and the table files; the migrations folder stays readable by Alchemy alone.
