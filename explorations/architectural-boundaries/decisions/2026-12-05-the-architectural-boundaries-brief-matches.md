---
type: Decision
title: "The architectural-boundaries brief matches"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "It matches; graduate it"
  - "It matches; hold the graduation"
  - "Changes first"
recommended: "It matches; graduate it"
answer: "It matches; graduate it"
---

# The architectural-boundaries brief matches

## Question

Does the [brief](../BRIEF.md) match what Benjamin wants built? It follows his
[answer](2026-12-05-editor-feedback-for-boundaries.md) of 2026-12-05: the law stays the authority, its write mode
generates each workspace's Oxlint restriction from the law's table, the generated file keeps the restrictions the
workspace already inherits, and the law refuses a stale file. The goal is seeded at
[goals/architectural-boundaries](../../../goals/architectural-boundaries/SPEC.md); the packet graduates when he says
the brief matches (explorations/README.md, Graduation, condition 4).

## Answer

Benjamin chose "It matches; graduate it"; the agent recommended the same (dialog, 2026-12-05). The packet
graduates to the goal [architectural-boundaries](../../../goals/architectural-boundaries/SPEC.md).

## Options

- **It matches; graduate it** (recommended). The packet is set to graduated and the goal's first slice can start;
  the regeneration trigger stays open and decides step 4 only.
- **It matches; hold the graduation.** The brief is signed, and the packet and goal wait.
- **Changes first.** He names what to change, and the brief is written again.

## Rationale

Nothing open blocks the first slice. The one open question, what runs the write mode after a manifest edit, is
logged with its own recommendation and decides the last step.

## How to reverse it

A later decision that supersedes this one sets the packet back to shape.
