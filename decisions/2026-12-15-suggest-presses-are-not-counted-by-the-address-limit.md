---
type: Decision
title: "Presses of Suggest fixes are not counted by the address limit"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave them uncounted"
  - "Count presses on the model's Api"
recommended: "Leave them uncounted"
answer: "Leave them uncounted"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** the address limit counted presses of Suggest fixes through `POST /imports/:id/suggest`, which is gone.
Presses now reach the model's Api, which has no address limit. Should they be counted again?

**Answer:** no. The day's 40 calls and the rule of one pass at a time still cap them, and a refused press makes no call
and costs nothing. The other option was a new address limit on the model's Worker.

I chose; the agent recommended the same.

**What it changes for the person:** nothing; a press is refused only by the running pass or the spent allowance, each
with its own words.
