---
type: Decision
title: "The quality shortlist's better-auth parts come before csv and vocabulary"
date: 2026-12-01
state: answered
---

**Decision:** Parts 0 to 4 of `goals/quality-shortlist-build` are done. Each "Later" part (5 to 22) waits for Benjamin's word. Which comes next? The agent recommended part 5 (`@beep/csv`'s diagnostic schemas), then parts 6 to 8 (`@beep/vocabulary`).

**Answer:** Parts 11, 13 and 14 (`@beep/better-auth`), in one pull request, skipping part 12, which waits for part 28. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose against the recommendation.

**Why:**
- schema-and-unions starts its lane a now, which holds `@beep/csv`, `@beep/vocabulary` and observability. Parts 5 to 8 would collide with it.
- Parts 9 and 10 (`@beep/openrouter`) meet its lane d.
- The orchestrator releases `@beep/csv` and `@beep/vocabulary` for parts 5 to 8 once lane a has merged.

Rejected: part 5, then parts 6 to 8. They collide with schema-and-unions lane a.

**Where:** `goals/quality-shortlist-build/PLAN.md`, "Later: ask before each part", on `main` at a7861fb9 (2026-12-01).
