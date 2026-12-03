---
type: Decision
title: "a nested internal/ folder is allowed inside its module folder"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

Effect puts a module's private parts in `X/internal/` beside a file `X.ts`. Here there are four nested `internal/`
folders, two of them vendored, and none has `X.ts` beside it. Ours are `packages/catalog/domain/src/Review/internal`
(3 files) and the CLI's `src/commands/Laws/internal` (44 files).

- Question: is a nested `internal/` allowed?
- Answer: "Allowed inside its module folder (Recommended)". A folder of a package's `src` (`Review/`, `Laws/`) may
  hold its own `internal/`. It needs no `X.ts` beside it: there are no barrels here, and a folder's modules are its
  kind files. Where the package has pattern keys, the nested folder has its own `null` key
  ([decision](2026-12-03-a-null-key-closes-each-internal-folder.md)). Nothing moves.
- Rationale: the private parts sit beside the files they serve. Rejected: "Only src/internal" (47 files would move)
  and "Effect's form exactly" (it needs `Review.ts` and `Laws.ts`, which module-taxonomy decision 33 argues
  against).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), step 5 (the standard's PS-13), step 13
  (`laws internals`, rule `nested-internal`, stops listing a nested folder as a break).
- Reverse: move the files up to `src/internal/` and have the law refuse a nested folder.
