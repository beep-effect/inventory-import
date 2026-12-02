---
type: Decision
title: "The step-9 list of lock-held bodies is drawn up now, and its approval waits for Benjamin"
date: 2026-12-01
state: answered
---

Step 9 of [schema-and-unions](../../../goals/schema-and-unions/PLAN.md) is Benjamin's one round over the rule bodies
the model lock holds ([decision](2026-11-30-lock-held-rule-bodies-wait-for-one-round-at-the-close.md)). 29 census
lines in catalog-domain were kept for it, and nobody had drawn up its list. The question came on 2026-12-01 while
Benjamin was away; he had delegated that night's decisions to the orchestrator, and the orchestrator chose the
recommendation. Benjamin can supersede it.

- Question: when is the before-and-after list drawn up for his review?
- Answer: "Draw it up now (Recommended)". An agent writes the list into the goal's history folder in a docs-only pull
  request, merged through the gate when green. It does not change `packages/catalog/domain/test/Catalog.lock.json` or
  any body: decision 6 names Benjamin as the one who approves the list, and the lock exists so that a person looks
  first. The approval round waits for him and is on his list.
- Rejected: drawing it up after the CLI's lane (step 7), with the close; and keeping the bodies as they are, which
  drops step 9 and keeps the 29 lines for good.
- Where: [the list](../../../goals/schema-and-unions/history/2026-12-01-step-9-lock-held-bodies.md); step 9 of the
  goal's PLAN.
- Reverse: a new decision; the list is a history file, and nothing else changed.
