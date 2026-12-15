---
type: Decision
title: "A second press of Suggest fixes is refused while a pass on that import runs"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Refuse while one runs"
  - "Run a second pass"
recommended: "Refuse while one runs"
answer: "Refuse while one runs"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** suggestions run as a pass the screen follows. If someone presses Suggest fixes again while a pass on the
same import is still running (in another tab, or another person), what happens?

**Answer:** the second press is refused with words ("Suggestions are already being worked out for this file") and takes
no call from the allowance. Everyone on the import sees the running pass. It is a new rule on `Import`, proved like the
others. The other option was today's behaviour: each press starts its own pass and, under decision 44, takes its own
call.

I chose; the agent recommended the same.

**What it changes for the person:** a second press during a pass no longer spends a second call of the day's 40.
