---
type: Decision
title: "A command no person pressed acts as the member who pressed, or as no one"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Presser, or no one"
  - "A system sender"
recommended: "Presser, or no one"
answer: "Presser, or no one"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** when the model sends a command no person pressed (the suggestion pass that follows a press, the
deadline on an unfinished upload), whom does it act as, and so whom does the Activity trail name?

**Answer:** the member whose press caused it, with the role they had at the press. Under decision 43 every suggestion
pass follows a press, so the pass acts as that member and the trail names them as today. The deadline's expiry checks
no permission and names no one. The other option was a sender that is no member (a fourth role), which every
permission rule would then have to handle and be proved again.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they read. Stored rows are unchanged.
