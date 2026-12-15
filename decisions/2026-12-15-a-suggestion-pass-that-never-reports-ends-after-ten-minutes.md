---
type: Decision
title: "A suggestion pass that never reports back ends ten minutes after the press"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Deadline: 10 minutes"
  - "Deadline: 1 hour"
  - "Only a reopen clears it"
recommended: "Deadline: 10 minutes"
answer: "Deadline: 10 minutes"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** a second press of Suggest fixes is refused while a pass runs. If a pass dies outright (its Worker is
stopped mid-pass), nothing marks it ended, and the import would refuse every later press. What ends such a pass?

**Answer:** a scheduled command ends the pass ten minutes after the press, with the sentence the screen already has
("No suggestions were made."), so the person can press again. A pass that reports back first is ended by its own
report and the deadline does nothing. The other options were an hour, as an unfinished upload has, or leaving the
import stuck until it is reopened.

I chose; the agent recommended the same.

**What it changes for the person:** a pass lost to a failure frees Suggest fixes within ten minutes. Their rows and
decisions are untouched.
