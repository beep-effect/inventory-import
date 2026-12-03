---
type: Decision
title: "Alchemy applies migrations; drizzle-kit generates them"
date: 2026-12-03
state: answered
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Deployed stages and `bun run dev` record their migrations in `__alchemy_migrations`. Pointing Alchemy at drizzle's ledger would start it empty and run 0001 again on every existing database. He was asked by dialog, with the recommended option
first, and chose it.

- Question: which tool applies migrations to which database?
- Answer: "Alchemy applies; drizzle-kit generates (Recommended)". Alchemy keeps applying on every deployed stage and in `bun run dev`, on its own ledger. `db:migrate` stays the app's command for the plain-Vite local database (wrangler reading the new folders, then the seeds and the dev secret). drizzle-kit generates, checks and runs studio, and never migrates a database Alchemy manages.
- Rationale: no deployed path changes. Rejected: "drizzle-kit migrate for local" (a third ledger).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: a new decision, with a way to carry each database's applied rows to the new ledger.
