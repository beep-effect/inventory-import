---
type: Decision
title: Choose a sender when a session erase matches more than one
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Choose sender
  - Erase all copies
recommended: Choose sender
answer: Choose sender
---

I chose to select a sender when several senders hold the same harness session ID. The agent recommended the same.
The command stops before changing anything until I select the person and machine. It erases that sender's copy and
records the chosen sender on the tombstone. Other senders' copies and bytes still referenced by a surviving file stay.
