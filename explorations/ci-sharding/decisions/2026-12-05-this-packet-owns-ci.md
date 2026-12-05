---
type: Decision
title: "This packet owns CI's job layout and runner wait; check-footprint keeps the workstation and its step 11"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "This packet owns CI"
  - "Fold into check-footprint"
recommended: "This packet owns CI"
answer: "This packet owns CI"
decides: goals/check-footprint
---

# This packet owns CI

## Question

[check-footprint](../../../goals/check-footprint/SPEC.md) is active, and its acceptance already says a pull request's
CI uses fewer runner-minutes and waits less for a runner; its step 11, the merge queue's width, is in progress. Who
owns CI's job layout and runner wait from here?

## Answer

Benjamin chose "This packet owns CI"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **This packet owns CI.** check-footprint keeps the workstation, the hook and its step 11 as built. CI's layout, the
  plan and the census graduate from here into a goal of their own, and check-footprint's CI acceptance line points at
  that goal.
- **Fold into check-footprint.** No new goal; this packet's decisions become steps of check-footprint, which then
  grows past its workstation subject and stays open longer.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one, before the goal is opened.
