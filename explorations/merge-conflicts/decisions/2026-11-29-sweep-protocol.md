---
type: Decision
title: "A sweep follows a protocol: one at a time, the command first, its output alone"
date: 2026-11-29
state: answered
reversal: "Delete the standard and the label check in `beep pr open`."
governs:
  - packages/tooling/tool/cli/src/commands/Pr/Pr.task.ts
---

Question: the rule for a repository-wide sweep. Pull requests 126, 130, 118, 95 and 139 changed 260 to 730 files
each, and 140 of the 253 source conflicts are in the 8 merges where a sweep met a feature branch.

Answer: one sweep open at a time, marked by a `sweep` label that `beep pr open` checks. The codemod lands first as a
command; the sweep pull request is only that command's output on fresh `main`, and merges the same hour. A feature
branch that meets it takes `main`'s side and reruns the command, never merges by hand. It is written as a standard
with its check. "I chose; the agent recommended the same."

Rationale: a sweep's diff is reproducible, so a conflict with it is settled by running it again. Rejected: the
protocol without the lock (two sweeps over the same files conflict with each other across hundreds of files), and
leaving sweeps to judgment (the cost is paid again each time).
