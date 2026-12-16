---
type: History
title: "ImportStore.matchColumn removed, 2026-12-04"
description: The follow-up the move-3 re-audit named, done once the Drizzle goal's ImportStore part 3 merged.
---

# `ImportStore.matchColumn` removed, 2026-12-04

The [re-audit](2026-12-04-move-3-reaudit.md) left one follow-up of catalog-07: the store's `matchColumn`, which nothing
called once the `/imports/:id/mapping` endpoint left ([#1105](https://github.com/beep-effect/inventory-import/pull/1105)).
It waited for the Drizzle goal's ImportStore part 3 ([#1139](https://github.com/beep-effect/inventory-import/pull/1139)),
read from `origin/main` at e7ab01d1.

Before removing it, `git grep` found no caller outside the store itself and tests: the port, the memory twin
(`Catalog.memory.ts`, `internal/memoryDrafts.ts`), the D1 adapter (`ImportStore.adapter.ts`,
`internal/importColumns.ts`), the test wrappers that pass every member through, `MatchRetry.slow` and two cases of
`WriteLimits.slow`.

What left with it:

- the port's member and the `ChoicesSaved` value it answered with;
- the memory twin's `matchColumnBy`;
- in `importColumns.ts`, the match's statements (its audit line, the choices' write, the decisions' rewrite), its
  guards and `MatchContention`; `columnsOf` builds no statements now, so it is a plain function, as `stagedOf` is;
- `MatchRequest` in `importKit.ts`;
- `MatchRetry.slow.test.ts`, which tested only the method;
- in `WriteLimits.slow`, the match step of the long-values case and the 50,000-row match case, whose setup the confirm
  case after it still uses (it now checks the save before that confirm).

What stays: `Rematch.rules` and its tests, and `draftTries`, which the handler's save still reads. `takenBackOfMatch`
is still read by `Waited.rules`; `planMatch` and `withTakeBacks` now have no caller outside their own tests, and leave
with the old save's judging (catalog-30) rather than in this change.
