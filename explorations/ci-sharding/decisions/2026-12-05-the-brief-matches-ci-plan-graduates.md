---
type: Decision
title: "The brief matches: the packet graduates to the goal ci-plan, and its first slice starts"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches; graduate and start"
  - "It matches; graduate, seed only"
  - "Not yet; I have changes"
recommended: "It matches; graduate and start"
answer: "It matches; graduate and start"
---

# The brief matches

## Question

Does [the brief](../BRIEF.md) match what Benjamin wants: one goal, `ci-plan`, of a census, the forced run moved to
the merge group, a plan job with a partition table and the two longest jobs cut at 8 minutes, its first slice the
census with the forced-run move?

## Answer

Benjamin chose "It matches; graduate and start"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **It matches; graduate and start.** `goals/ci-plan` is seeded from the brief and the first slice starts in a lane
  of its own.
- **It matches; graduate, seed only.** The goal waits for his word to start.
- **Not yet; I have changes.** The packet stays in shape and the brief is rewritten first.

Recommended: the first. The bursts are happening now, and the forced-run move alone takes a third of a merged pull
request's jobs off the runners.

## Reversing it

The goal is set to `dropped` or `parked` by his word; the packet's research and decisions stay.
