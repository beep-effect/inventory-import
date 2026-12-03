---
type: Decision
title: "The root forwards db:make-migrations and not db:studio"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Only db:make-migrations"
  - "Both, as first asked"
  - "Neither, app only"
recommended: "Only db:make-migrations"
answer: "Only db:make-migrations"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-the-db-scripts-are-app-cli-commands#the root package.json lines forward to them"
---

Raised by [goals/drizzle](../../../goals/drizzle/PLAN.md), step 8, which builds `db make-migrations` and `db studio`
in the app's CLI. My drizzle request asked for `db:migrate`, `db:make-migrations` and `db:studio` at the root. My
[root-scripts decision](2026-12-03-the-roots-scripts-are-a-short-named-list.md) of the same day keeps sixteen root
names, says `db:make-migrations` "is added when a generator exists", and leaves `db:studio` off. I was asked by dialog,
with the recommended option first. I chose it; the agent recommended the same.

- Question: which root names does step 8 add?
- Answer: "Only db:make-migrations". The generator now exists, so its name returns to the root as one line that
  forwards to the app's, as `db:migrate` and `db:reset` do: seventeen root names. `db studio` has no root name and is
  run from the app (`bun run --cwd apps/inventory db:studio`).
- Rationale: the root-scripts decision already said when `db:make-migrations` returns; studio is opened rarely and
  only on a local database, so it does not earn a root name.
- Rejected: "Both, as first asked" (an eighteenth name the root list left off); "Neither, app only" (it would take
  back the clause that brings `db:make-migrations` back).
- Changes: the drizzle goal's acceptance line that all three exist at the root now reads `db:migrate` and
  `db:make-migrations` at the root, all three in the app.
- No stored data is touched.
- Reverse: add or remove the one forwarding line and its name in the law's list.
