---
type: Decision
title: "The pool goes on every machine but grok-bot"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "All six"
  - "DankStation and the three workers"
  - "DankStation first, others as time allows"
recommended: "All six"
answer: "We can skip grok-bot as it is unreliably available."
---

Question: which machines get the whole pool (four Claude, four credit and two ChatGPT instances, and the switch)
before I leave?

Answer: "We can skip grok-bot as it is unreliably available." DankStation, beep-worker, tbk-worker, dankserver and
tom-pc-1-wsl; not grok-bot. The agent recommended all six.

Rationale: grok-bot is asleep or unreachable too often to count on. Five machines are ten ChatGPT sign-ins, not
twelve.

Reverse: add grok-bot to the manifest's machines and enroll it.
