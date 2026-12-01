---
type: Decision
title: "The vocabulary's coherence rules stay in its gate, not in the schema"
date: 2026-12-01
state: answered
---

**Decision:** 4 findings in the vocabulary's coherence gate (Rules.rules.ts:671 C10, :426 C6, :770 C14, :351 C4). Rules like 'a scheme has a concept' or 'no class is named twice' are checked by the gate after decoding, instead of being refused by the schema. Where should they live? Held by the package quality loop; shortlist round 6 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Vocab gate").

**Answer:** Keep them in the gate. One run reports every problem in a vocabulary at once. Nothing changes. I chose; the agent recommended the same.

**Why:** One run of the gate reports every problem in a vocabulary at once; moving the rules into decoding would stop at the first. Nothing changes. Rejected: Move into the schema (Decoding refuses at the first problem, and the gate code gets smaller, but one run shows fewer findings).

**Where:** `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:671`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:426`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:770`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:351`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
