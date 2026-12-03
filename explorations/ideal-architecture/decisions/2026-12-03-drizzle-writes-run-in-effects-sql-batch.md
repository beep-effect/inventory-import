---
type: Decision
title: "Drizzle reads run direct; Drizzle writes run in Effect's SQL batch"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). `drizzle-orm/effect-d1` at rc.6 has no batch, and its
`db.transaction` calls `withTransaction`, which `@effect/sql-d1` answers with a defect ("transactions are not
supported in D1"). Confirm and take-back are one atomic D1 batch today. He was asked by dialog what Drizzle does at
runtime, with "reads direct, writes built by Drizzle and run inside our `D1.batch`" recommended, and answered in his
own words: "I'm pretty sure effect recently shipped its own sql batching ... can we use this?"

- Question: what does Drizzle do at runtime, given no batch and no transaction on D1?
- Answer: use Effect 4.2's SQL batching. Checked in the installed `effect` 4.2.0: `SqlClient.batch` takes a list of
  `Statement`s (`effect/sql/SqlClient`, since 4.2.0), and `@effect/sql-d1`'s `D1Client.batch` sends them as one
  atomic D1 batch. Our `D1.batch` in `@beep/d1` already runs on it. So reads run through `drizzle-orm/effect-d1`,
  and a write is built with Drizzle, turned into a `Statement` (`sql.unsafe(q.sql, q.params)` from `.toSQL()`) and
  run in that batch. SQL Drizzle cannot express stays hand-written in the same batch.
- Rationale: it is the batching he pointed at and the one the driver already uses; every atomic write stays atomic.
  Rejected: "tables and drizzle-kit only" (the Effect integration unused) and "patch a batch into effect-d1" (a
  patch carried on a release candidate).
- Not checked: a Drizzle-built statement has not yet been run through the batch; the plan's first query step does.
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: move writes to `db.batch` when drizzle's effect-d1 ships one.
