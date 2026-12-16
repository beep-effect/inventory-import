---
type: Decision
title: "Drop all nine Row 11 items from alchemy-domain-uptake"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#11
options:
  - "Drop all 9 Row 11 items from alchemy-domain-uptake"
  - "Move the 5 Vault/Sealed PII items (host-35, ops-11..13, tests-39) to a future privacy packet and drop the other 4"
  - "Keep all 9 Row 11 items open in alchemy-domain-uptake until after Move 6"
recommended: "Drop all 9 Row 11 items from alchemy-domain-uptake"
answer: "Drop all 9 Row 11 items from alchemy-domain-uptake"
---

# Drop all nine Row 11 items from alchemy-domain-uptake

## Question

Row 11 (`none: against an answered decision, or no move`) of [PLAN.md](../../../goals/alchemy-domain-uptake/PLAN.md) held 9 remaining `todo` items in [INVENTORY.md](../../../goals/alchemy-domain-uptake/INVENTORY.md) (besides `tests-40`, `tests-41`, and `tests-42`, which are already `done` scratchpad tooling):

- **Compaction / daily rollover:** `catalog-48`, `usage-12`, `usage-13` (against answered decisions 25 and 26 in [DECISIONS.md](../DECISIONS.md)).
- **Live open item editor stream:** `web-43` (not assigned to a move).
- **Per-subject Vault / Sealed PII erasure:** `host-35`, `ops-11`, `ops-12`, `ops-13`, `tests-39` (against answered decisions 38 and 39 in [DECISIONS.md](../DECISIONS.md)).

Should all 9 items be dropped from `goals/alchemy-domain-uptake`, should the 5 PII items split into a future privacy packet while dropping 4, or should all 9 stay open until after Move 6?

## Answer

Drop all 9 Row 11 items from alchemy-domain-uptake. Benjamin chose; the agent recommended the same. Earlier answered decisions (25, 26, 38, and 39) remain in force, and `alchemy-domain-uptake` finishes cleanly at Move 10 without carrying contradictory `todo` items at the bottom of the plan. If per-subject PII erasure or compaction is wanted later, it can open as its own dedicated exploration and goal.

## Rationale

Every item in the 9 conflicts with previously settled domain decisions (`25`, `26`, `38`, `39`) or represents unscheduled extra scope outside Moves 1–10; keeping them `todo` inside `alchemy-domain-uptake` prevented the goal from having an unambiguous completion boundary.

- **Rejected — Move 5 PII items to a future privacy packet now:** Pre-creates unrequested privacy backlog commitments when `ideal-architecture` already queues packet openings deliberately.
- **Rejected — Keep all 9 open until after Move 6:** Leaves resolved contradictions open inside the goal plan.

## How to reverse

Open a new exploration or goal specifically for event compaction, live-editing `ItemEditor`, or per-subject Vault/Sealed PII erasure.
