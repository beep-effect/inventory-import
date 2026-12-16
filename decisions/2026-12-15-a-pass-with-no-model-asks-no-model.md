---
type: Decision
title: "A suggestion pass with no model to ask answers by the rules without asking"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Skip the ask"
  - "Keep the ask"
recommended: "Skip the ask"
answer: "Skip the ask"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** with the model's status Off or NoKey, a press of Suggest fixes takes no call from the day's allowance,
but the pass still asked the adapter, which failed NoKey, or Off when AI is turned off, and the rules answered
(catalog-40 of the
[inventory](../goals/alchemy-domain-uptake/INVENTORY.md)). Does a pass with no model to ask still ask?

**Answer:** it skips the ask. When the status is Off or NoKey, the pass answers by the rules at once, with the same
stored outcome and the same reason the person reads today. The other option kept the ask, a call to the adapter that
can only fail.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they read. The pass ends at once with the rules' answer and the same
reason, and no call is taken from the day's 40.
