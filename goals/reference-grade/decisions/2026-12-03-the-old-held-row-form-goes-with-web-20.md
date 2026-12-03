---
type: Decision
title: "the old kept form of a held row goes with alchemy-domain-uptake web-20"
date: 2026-12-03
state: answered
---

Line 17 of `DECISIONS.md`'s "Known wrong or missing", in step 9 of this goal. Asked by dialog through the
orchestrator, the recommended option first.

**Question:** the kept form of a held row is a tagged union built by hand. It is now `OlderHold`, read only from what
older pages saved; no code builds it, and only tests write that saved form. Tie it to the goal that removes it, or
accept it as it is?

**Answer:** I chose to tie it to alchemy-domain-uptake web-20; the agent recommended the same. The reading code goes
when the browser stops keeping decisions.

**Why:**
- Until then, waiting rows saved by older pages are still read, so the person loses none of them.
- Rejected: accept as is now. Nothing would change for anyone's data, but the reading code would outlive its reason.

**Where:** `storedWaiting.ts` in `packages/catalog/web`; web-20 of
[alchemy-domain-uptake](../../alchemy-domain-uptake/PLAN.md). Row 17 of
[step 9](../PLAN.md#step-9-known-wrong-or-missing).
