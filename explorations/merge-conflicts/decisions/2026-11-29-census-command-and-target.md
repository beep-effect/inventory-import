---
type: Decision
title: "The census is a command, and the goal is done by its count"
date: 2026-11-29
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Conflicts/Conflicts.rules.ts#targetLines
reversal: "Drop the target from the goal's acceptance; the command stays."
---

Question: how the result is measured and what makes the goal done.

Answer: the census becomes `bun run beep conflicts census` (the merge-tree replay, by kind of file). The goal is done
when, over the 50 merges after its last step lands, no merge conflicted in a log, plan, ledger, generated test or
root registry only. "I chose; the agent recommended the same."

Rationale: measured from git, not asserted, and a new shared file shows up in the next census. Rejected: the command
with no target (nobody checks the conflicts went away), and neither (a regression goes unnoticed until it hurts).
