---
type: Decision
title: "The model key check endpoint, POST /system/ai-check, is removed"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove it"
  - "Keep it, fix the words"
recommended: "Remove it"
answer: "Remove it"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** `POST /system/ai-check` checks that the model key works and takes a call from the allowance. It is in no
list of decision 31 and no screen calls it. Once the gateway goes, does it stay?

**Answer:** it is removed: the endpoint, `AiCheck`, the purpose `check`, its address-limit line and its tests. The
other option was keeping it, sending `TakeCall` itself, with its 429 words corrected to decision 25's day.

I chose; the agent recommended the same.

**What it changes for the person:** nothing on any screen. The allowance loses a way to be spent that no screen used.
