---
type: Decision
title: "A red nightly run counts as main red: the gate stops merges until it is repaired"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "It counts as main red: the gate stops merges"
  - "An issue only; merges continue"
  - "Stop merges only for a wrong skip"
recommended: "It counts as main red: the gate stops merges"
answer: "It counts as main red: the gate stops merges"
---

# A red nightly run counts as main red

## Question

The nightly forced run of everything on `main` is the backstop for a wrong skip
([the merge group proves and main replays](2026-12-05-the-merge-group-proves-and-main-replays.md)). What happens
when it is red?

## Answer

Benjamin chose "It counts as main red: the gate stops merges"; the agent recommended the same (dialog, 2026-12-05).

A red night sets the state the merge gate already refuses on. It opens an issue that names the failing check and
the pull requests merged since the last green night. The rule that skipped the check is turned off until the repair
lands. Merges wait for the repair.

## Options

- **It counts as main red: the gate stops merges.**
- **An issue only; merges continue.** A broken `main` can collect more merges before anyone looks.
- **Stop merges only for a wrong skip.** A failure selection did not cause opens an issue only; the run must then
  judge its own cause.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
