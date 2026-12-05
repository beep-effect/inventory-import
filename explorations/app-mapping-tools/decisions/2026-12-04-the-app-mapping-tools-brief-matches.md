---
type: Decision
title: "The brief matches"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches"
  - "Matches, but agents may also edit existing records"
  - "Not yet"
recommended: "It matches"
answer: "It matches"
---

# The brief matches

## Question

Does the [brief](../BRIEF.md) match what Benjamin wants built, with his answers on public sites, the session
check and the name written in? He read it with a summary shown beside the question; the
pull request that adds this packet is where he reads this wording.

## Answer

Benjamin chose; the agent recommended the same: "It matches". The packet graduates into the goal
[app-mapping-tools](../../../goals/app-mapping-tools/SPEC.md). His signature covers the brief's reading of the rule
on writes: an agent edits and deletes only records on its own list, never one it did not create. The goal is written and not started; nothing is built until he says so.

## Rationale

- Matches, but agents may also edit existing records: the guard would let through edits and deletes of records
  it did not create.
- Not yet: nothing graduates.

## How to reverse

A new decision that reopens the brief; the goal's SPEC follows it.
