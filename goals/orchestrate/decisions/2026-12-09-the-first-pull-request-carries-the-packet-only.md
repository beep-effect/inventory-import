---
type: Decision
title: "The first pull request of orchestrate carries the packet only"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Packet only"
  - "Packet plus step 1"
recommended: "Packet only"
answer: "Packet only"
---

# The first pull request of orchestrate carries the packet only

**Question.** Should the pull request that opens `goals/orchestrate` carry only the packet, or also build step 1
(`beep orchestrator who` and `claim` on the record)?

**Answer.** Packet only. Benjamin chose it; the agent recommended the same.

**Rationale.** A documents-only pull request merges quickly, and step 1 starts on its own branch once these answers
are in `main`. Rejected: the packet and step 1 together (code waits on CI and review, and an answer that changes the
design would be redone in it).

**Reverse.** Nothing to reverse once merged; a later step may carry more than one step if Benjamin asks.
