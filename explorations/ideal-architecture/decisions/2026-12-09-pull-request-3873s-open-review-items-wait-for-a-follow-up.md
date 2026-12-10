---
type: Decision
title: "Pull request #3873's open review items wait for a follow-up goal, not a patch in the repin"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Defer to a follow-up goal"
  - "Add alchemy-ontology.patch now"
recommended: "Defer to a follow-up goal"
answer: "Defer to a follow-up goal"
---

Five review items on [alchemy-run/alchemy#3873](https://github.com/alchemy-run/alchemy/pull/3873) are still in the
`62821d8` build of `@alchemy.run/ontology`:

1. `Read.ts`: `subjects()` does not check that the caller may read the value (`mayRead` on the property's range), as
   `values()` checks the subject.
2. `Read.ts`: `values()` and `subjects()` ask `store.has` once per row found.
3. `Sql.ts`: on Postgres, MySQL and SQLite, `setup` runs the indexes and views before the `ALTER TABLE ... ADD COLUMN`
   of a column added since, so an index or view on that column fails against an existing table.
4. `Sql.ts`: an integer or decimal read back as text or a `bigint` goes through `Number(value)`, losing precision past
   2^53.
5. `SqlCompile.ts`: two functional properties whose SQL names are the same (`heldBy`, `held_by`) share one column
   unchecked; only `id` and `_declared` are guarded.

`Mention` is gone from the build (`feat(ontology)!: remove Mention`); `scratchpad/experiments/ontology/Mention.ts`
keeps its own copy. None of the five stops the package being vendored; each matters once a SQL store is used. One
question. I chose; the agent recommended the same.

- Patch them in the repin, or later? Options: "Defer to a follow-up goal (Recommended)"; "Add alchemy-ontology.patch
  now". Answer: the repin only vendors. The agent-memory and ontology goal patches the items it meets, each with a test
  that fails without its patch (`docs/patches.md`), unless upstream fixes them first.

Rejected:

- `packages/patches/alchemy-ontology.patch` in the repin: it widens the pull request, and adds a patch every repin
  carries, before any code here uses the store.
