---
type: Decision
title: "workflow-table: steps 1 to 3 on Codex now, the runner on a Claude lane after December 13"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/workflow-table
options:
  - "Codex 1–3 now, rest Dec 13"
  - "Whole goal on Cursor Opus now"
  - "Wait for Dec 13"
recommended: "Codex 1–3 now, rest Dec 13"
answer: "Codex 1–3 now, rest Dec 13"
superseded_by:
  - "explorations/builder-runtime/decisions/2026-12-10-workflow-table-steps-1-to-3-on-cursor-opus#which lane builds steps 1 to 3"
---

# workflow-table: steps 1 to 3 on Codex now, the runner on a Claude lane after December 13

## Question

Codex (`gpt-6.2-sol`) declined the goal twice, even when the brief said plainly that it is the app's business-process
engine. Both times it offered the schemas, the save-time check and the pure reducer, and declined the runner on the
saga engine. A refusal is not a quota failure, so the fallback chain does not apply by itself. How does the goal run?

## Answer

Codex 1–3 now, rest Dec 13. I chose; the agent recommended the same. Codex builds steps 1 to 3 (the package, the eight
schemas, `checkDefinition` and `step`, the contracts with in-memory adapters) in one pull request. Step 0 (reading the
vendored engine) and steps 4 and 5 (the runner, retry schedules) wait for a Claude Opus lane once the Claude cap resets
on 2026-12-13. Step 6 closes the goal after all of these.

## How to reverse

Start steps 0, 4 and 5 on any lane that takes them. Nothing built by steps 1 to 3 depends on which model built them.
