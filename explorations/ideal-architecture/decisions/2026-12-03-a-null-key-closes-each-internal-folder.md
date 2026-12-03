---
type: Decision
title: "a null key closes each internal/ folder to a pattern key"
date: 2026-12-03
state: answered
---

Raised by [goals/public-surface](../../../goals/public-surface/SPEC.md), step 4, from
[the census](../research/06-public-surface-census.md). He was asked by dialog, with the recommended option first,
and chose it.

A pattern key's `*` crosses `/`, so in a package with a pattern key and an `internal/` folder a file under
`internal/` whose name fits the pattern would be opened. The census counts 11 such folders in 10 packages and no
file reached today (`catalog-domain`'s `./*.value` would open `src/Review/internal/Row.value.ts` if one existed).

- Question: how should a package close `internal/` to its pattern keys?
- Answer: "null key per folder (Recommended)". A package with a pattern key writes `"./internal/*": null`, and one
  such line for each `internal/` folder at any depth, as Effect does. The law checks that each folder has its line.
- Rationale: Node itself then refuses the path, whatever the file is named. Rejected: "Refuse kind endings inside"
  (it would refuse 3 files today and closes nothing in Node; it rests on naming) and "Both" (closed twice).
- Lands with: [goals/public-surface](../../../goals/public-surface/PLAN.md), steps 5 to 10 for each family, step 12
  for the UI packages, step 13 for the refusal (`laws internals`, rule `undenied-internal`).
- Reverse: remove the lines and have the law refuse a kind ending under `internal/`.
