---
type: Decision
title: "Launch reference-grade Steps 4, 5, 13, and 14 while holding alchemy-off-the-pin"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Launch goals/reference-grade (Steps 4/5/13/14) and keep alchemy-off-the-pin held — Reconcile reference-grade Step 4/5 acceptance, run Step 13 headless browser walk and Step 14's four fresh-agent trials now, while holding alchemy-off-the-pin (npm release migration) to avoid bun.lock and vendor churn against alchemy-domain-uptake and Wave C."
  - "Launch both reference-grade (Steps 4/5/13/14) and alchemy-off-the-pin — Waive the 2026-12-03 sequencing hold on alchemy-off-the-pin and run both lanes in parallel despite lockfile overlap with in-flight goals."
  - "Hold both until alchemy-domain-uptake finishes — Avoid running reference-grade Steps 13–14 twice (Step 15 final re-rating still waits on alchemy-domain-uptake) and keep alchemy-off-the-pin queued behind it."
recommended: "Launch goals/reference-grade (Steps 4/5/13/14) and keep alchemy-off-the-pin held — Reconcile reference-grade Step 4/5 acceptance, run Step 13 headless browser walk and Step 14's four fresh-agent trials now, while holding alchemy-off-the-pin (npm release migration) to avoid bun.lock and vendor churn against alchemy-domain-uptake and Wave C."
answer: "Launch goals/reference-grade (Steps 4/5/13/14) and keep alchemy-off-the-pin held — Reconcile reference-grade Step 4/5 acceptance, run Step 13 headless browser walk and Step 14's four fresh-agent trials now, while holding alchemy-off-the-pin (npm release migration) to avoid bun.lock and vendor churn against alchemy-domain-uptake and Wave C."
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-alchemy-off-the-pin-is-removed#alchemy-off-the-pin is held until reference-grade is done"
---

# Launch `reference-grade` Steps 4, 5, 13, and 14 while holding `alchemy-off-the-pin`

I chose; the agent recommended the same.

## Question

[goals/reference-grade](../goals/reference-grade/PLAN.md) has unblocked work left (reconciling Steps 4–5, Step 13 headless browser walk, and Step 14's four fresh-agent trials), while [goals/alchemy-off-the-pin](../goals/alchemy-off-the-pin/PLAN.md) (Steps 2–5) is held only by the 2026-12-03 sequencing decision after `reference-grade`. What should we start here?

## Answer

Launch goals/reference-grade (Steps 4/5/13/14) and keep alchemy-off-the-pin held — Reconcile reference-grade Step 4/5 acceptance, run Step 13 headless browser walk and Step 14's four fresh-agent trials now, while holding alchemy-off-the-pin (npm release migration) to avoid bun.lock and vendor churn against alchemy-domain-uptake and Wave C.

## Rationale

Starting the unblocked steps of [goals/reference-grade](../goals/reference-grade/PLAN.md) retires its standalone walk, trials, and acceptance reconciliation immediately while leaving Step 15's final re-rating behind `alchemy-domain-uptake`, and keeping [goals/alchemy-off-the-pin](../goals/alchemy-off-the-pin/PLAN.md) held avoids `bun.lock` and vendored-package collisions with active domain and Wave C pull requests.

- **Rejected — Launch both reference-grade (Steps 4/5/13/14) and alchemy-off-the-pin:** Creates lockfile and Alchemy dependency churn against active in-flight lanes.
- **Rejected — Hold both until alchemy-domain-uptake finishes:** Leaves Steps 4, 5, 13, and 14 of `reference-grade` idle even though none of them require `alchemy-domain-uptake` to run.

## How to reverse

Launch [goals/alchemy-off-the-pin](../goals/alchemy-off-the-pin/PLAN.md) once `reference-grade` and overlapping `bun.lock` lanes settle, or pause `reference-grade` via its plan.
