---
type: Decision
title: "Review history keeps the newest 200 undo steps, live and saved, and a label shortens the value"
date: 2026-12-01
state: answered
---

**Decision:** Saved progress caps undo history at 200 steps and each undo label at 200 characters, but the live review has neither cap, so from the 201st edit (or one group choice with a long value) saving throws and a refresh then loses the person's work without a word. Which rule. Held by the package quality loop (review, two findings), shortlist round 1 ([shortlist](../goals/package-quality-loop/shortlist.md)).

**Answer:** Live and saved history both keep the newest 200 undo steps, and a label shortens the chosen value with an ellipsis. I chose; the agent recommended the same.

**Why:** Row decisions are stored apart from history, so nothing decided is lost; only undo past 200 steps goes, and saving never stops. Rejected: lift both caps (saved progress grows with every edit); leave as is.

**Where:** `packages/review/src/SavedProgress.schema.ts:56` and `:84`, the live history at `packages/review/src/ReviewDraft.rules.ts:526` and the label at `:636`, on `main` at 16b14fe6. Not built yet.
