---
type: Decision
title: "Codex keeps its stale generated memory of the old helper"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "Leave it"
  - "Clear all Codex memory"
  - "One-time hand edit"
recommended: "Leave it"
answer: "Leave it"
---

# Codex keeps its stale generated memory of the old helper

## Question

Codex's generated memory still names the deleted `op-human` helper, built from one row in each of its two memory databases. Codex has no command to forget one memory, and `codex debug clear-memories` wipes them all. What happens?

## Answer

I chose to leave it; the agent recommended the same. The global instructions override it. It is recorded as a known stale memory in the goal's receipt.

## How to reverse

Clear all Codex memory with Codex stopped, or hand-edit the one row and its generated files, keeping backups.
