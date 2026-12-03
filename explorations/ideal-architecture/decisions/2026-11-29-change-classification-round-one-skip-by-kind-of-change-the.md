---
type: Decision
title: "change classification, round one: skip by kind of change, the profile only, relevance by the workspace graph"
date: 2026-11-29
state: answered
---

Question: beep-effect runs only the checks a kind of change can fail (its Change Profile: `docs_only` and a relevant
flag per lane, read from the diff; and under it a verification route of 28 change atom kinds). Here every pull request
runs every job: of the last 60 merged, 14 changed only documents and each paid a full run (#164: 674 s, every job).
[ci-speed](../../../goals/ci-speed/SPEC.md) set this aside ("no job that skips checks for documentation-only changes";
AUDIT, "Looked at and set aside": "The cache gives the same saving and skips nothing"), and the shared cache is still
off. Is that non-goal reversed; how much of beep-effect's design comes over; and what decides that a job is relevant?
Answer: I chose each; the agent recommended the same each time.

- The non-goal is reversed: a pull request is classified and the jobs its change cannot fail are skipped. The cache
  stays the plan for code changes; a warm cache still starts every runner and installs, a skipped job starts nothing.
  This supersedes ci-speed's non-goal and its AUDIT line. Rejected: the cache first and a measurement after; local
  commands only.
- The profile only: one table from kinds of change to checks, `docs_only` and a relevant flag per CI job. The atom
  route (change atoms, footprints, refinements) is left out by name; it skipped 2.4% of beep-effect's lane runs and
  this repository has eight jobs. Rejected: `docs_only` alone; both layers.
- A job is relevant when the diff reaches its subject workspaces through the dependency graph, which `check affects`
  already answers for `two-reviewers`; one small pattern table says what a document is. Rejected: a regular
  expression per lane, kept in step with the graph by hand (beep-effect has six relevance models side by side);
  turbo's `--affected` alone, which cannot skip a job before its runner, checkout and install are paid.

Reverse: remove the classification job and the `if:` conditions from `ci.yml`; every job runs on every pull request
again, and ci-speed's non-goal stands as written.
