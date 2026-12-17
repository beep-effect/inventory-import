---
type: Decision
title: "Each model suggestion is scored by a call of its own"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "One per suggestion"
  - "Up to five per pass"
  - "One per pass"
recommended: "One per suggestion"
answer: "One per suggestion"
---

Asked as usage-10 (scored suggestions) began, after decisions 45 to 47 of the brief were adopted.

**Question:** TypeSafe gives one probability per call, and each scoring call counts against the organization's 40
model calls a day (decision 47). One suggestions pass can propose many fixes. How many scoring calls does a pass take?

**Answer:** I chose one call for each suggestion; the agent recommended the same. Each model suggestion has its own
number beside it. A pass with 12 model suggestions takes 12 scoring calls and the one suggest call. When the day's
calls run out, the rest are stored with no score: the guard's word is unchanged and nothing is lost.

**Why:**
- A number beside one fix is worth reading only when it was asked about that fix.
- Rejected, up to five per pass: the sixth suggestion would have no number for no reason the person can see.
- Rejected, one per pass: the same number beside every fix says little about any of them.
