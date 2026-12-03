---
type: Decision
title: "The two `supersedes:` sentences of 2026-12-03 are rewritten before the freeze"
date: 2026-12-03
state: answered
reversal: "Put the two sentences back and name both in the list of values written before the freeze."
---

Question: while step 1 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) was being built, two decisions landed on `main` with `supersedes:` written as a sentence: [a kind's copy file and laws live in a file beside the registry](../../ideal-architecture/decisions/2026-12-03-a-kinds-copy-file-and-laws-live-in-a-file-beside-the-registry.md) and [the map names no goal or exploration](../../ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes.md). The step's check reads `supersedes:` as a list of decisions and refuses a sentence. The freeze was not on `main` yet. What becomes of the two?

Answer: both are rewritten before the freeze lands, in a pull request of their own: each sentence becomes a list naming the older decision and the part, as `<path without .md>#<part>`. Step 1 then marks the three older decisions with `superseded_by:` through `bun run beep decisions supersede`; each was replaced in part, so each stays `answered`. The sentence of 2026-11-29 in `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md` stays the one value kept as written. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: it is the same line as his answer on the four decisions superseded by hand, recorded with step 1: no exception to remember, and a reader of an older file sees which part of it was replaced. Rejected: rewriting the 2026-11-29 sentence too, which changes what the goal's SPEC says of it; and keeping both as named exceptions, which leaves three older decisions unmarked.

Lands with: its own pull request, before step 1 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md).
