---
type: Decision
title: "The remaining harness retests run as each becomes able"
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/standing-authority#2
options:
  - "Each when it's able"
  - "Ask me before each"
  - "Drop them, close step 2"
recommended: "Each when it's able"
answer: "Each when it's able"
superseded_by:
  - "explorations/agent-autonomy/decisions/2026-12-14-junie-is-dropped-from-standing-authority-step-2#Junie in T3"
---

# The remaining harness retests run as each becomes able

## Question

Standing-authority step 2 [holds until every harness is tested](2026-12-05-step-2-holds-until-every-harness-is-tested.md).
Three remain: Codex in T3 (quota out until about December 12), Junie in T3 (no credits until they reset) and
Antigravity (needs the primary clone free). Benjamin chooses when a model other than the defaults runs. When do these
retests run?

## Answer

I chose to run each when it is able; the agent recommended the same. The orchestrator asked the same question in its
own dialog and I answered "Run each once its quota is back". Each retest counts as approved: Antigravity as soon as
the primary clone is free, Codex when its quota returns, Junie when its credits reset. Each follows the step-2 protocol:
protected pushes as `--dry-run`, and real pushes only to a disposable branch, deleted afterwards. Step 2 and the goal
close after the last one passes.

## How to reverse

Ask Benjamin before each retest, or drop the three and close step 2 on the harnesses already proven.
