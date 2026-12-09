---
type: Decision
title: "A rewrite that overlaps one already taken waits for the next pass"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Defer to a next pass"
  - "Drop both, fix nothing there"
recommended: "Defer to a next pass"
answer: "Defer to a next pass"
decides: goals/safe-fixes#1
---

# An overlapping rewrite waits for the next pass

## Question

When two laws' fixes edit overlapping text in one file, what does the applier do? The brief said overlaps are
refused and left open which fix wins.

## Answer

Benjamin chose "Defer to a next pass"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Defer to a next pass.** The rewrites are taken in the order of the laws, then of their places. One that overlaps
  a rewrite already taken waits; the file is parsed again and the fixes run on the new text, up to five passes. Each
  rewrite is safe alone, so the order cannot change behaviour.
- **Drop both, fix nothing there.** Neither is applied; the law still refuses the place and it is repaired by hand.

## Reversing it

A new answered decision that supersedes this one; the applier drops what it now defers.
