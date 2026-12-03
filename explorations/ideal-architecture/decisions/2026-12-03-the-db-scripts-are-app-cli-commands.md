---
type: Decision
title: "db:migrate, db:make-migrations and db:studio are the app CLI's commands"
date: 2026-12-03
state: answered
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-the-root-forwards-db-make-migrations-and-not-db-studio#the root package.json lines forward to them"
---

Raised by [goals/drizzle](../../../goals/drizzle/SPEC.md). Benjamin asked for `db:migrate`, `db:make-migrations` and `db:studio` in `package.json`. drizzle-kit's `migrate` and `studio` take only a config file, and studio needs the path of a local SQLite file. He was asked by dialog, with the recommended option
first, and chose it.

- Question: how are the three `db:` lines wired?
- Answer: "App CLI commands (Recommended)". `db migrate` (the existing command, re-pointed), `db make-migrations --name <n> [--check]` and `db studio [--target dev|vite]` are `effect/cli` commands in `apps/inventory/cli` that call drizzle-kit. The root `package.json` lines forward to them, as `db:reset` does. `--check` is CI's gate that the tables and the migrations agree. Studio opens a local database only.
- Rationale: commands-only puts what a database command means on the app's CLI, and studio must be told which file. Rejected: "plain drizzle-kit lines" (no gate, no target) and "CLI commands + remote studio" (a write in studio would change deployed rows).
- Lands with: [goals/drizzle](../../../goals/drizzle/PLAN.md).
- Reverse: point the lines at drizzle-kit's binary.
