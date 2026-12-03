---
type: Decision
title: "The quality shortlist's access-contract part comes next, outside the drivers"
date: 2026-12-01
state: answered
---

**Decision:** schema-and-unions lane d holds `@beep/better-auth` and `@beep/openrouter` until its #505 merges, and lane a holds `@beep/csv` and `@beep/vocabulary`. No open pull request touches the source of infra (parts 16, 17), model-app (18), ontology (20) or access-contract (22). Which part comes next? The agent recommended part 22.

**Answer:** Part 22, `@inventory/access-contract`: the API document's six access findings. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the agent's recommendation.

**Why:**
- schema-and-unions lane g (`access-*`) is held and not started, so access-contract is free.
- Lanes i (ontology) and l (`apps/model` and infra) started tonight. Parts 16, 17, 18 and 20 wait until they merge.

Rejected:
- Parts 16 and 17 (infra), part 18 (model-app) and part 20 (ontology): their lanes started tonight.

**Where:** `goals/quality-shortlist-build/PLAN.md`, part 22, on `main` at 650c2811 (2026-12-01).
