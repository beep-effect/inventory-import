---
type: Decision
title: modeling-ports lands each package when it is green
date: 2026-12-10
state: answered
decides: goals/modeling-ports
chose: benjamin
asked: dialog
options:
  - Land each package when green
  - Land #1607 now, then hold
  - Keep the hold
recommended: Land each package when green
answer: Land each package when green
---

# modeling-ports lands each package when it is green

## Question

The port pull requests #1607 and #1627 were drafts with a `hold` label, and the rule was to land one only when every
package listed on it was ported and every hosted check passed. #1607 listed nine packages with one done; #1627 listed
eight with one done. knowledge-substrate waits on `@beep/text` and `@beep/rdf` from #1607. Should a port land each
package as soon as it is green?

## Answer

Land each package when green. A port pull request carries the packages that are ported and pass every hosted check,
drops its `hold` label and goes through the gate; the packages not yet ported move to the next pull request.

## Why

A package that is done and green waits on nothing in the packages after it, and holding it blocks the goals built on
it. More pull requests go through the queue, and each is smaller.

## Rejected

- Land #1607 now, then hold: unblocks knowledge-substrate once, and the next package waits again.
- Keep the hold: knowledge-substrate keeps waiting for packages it does not use.

## Reversing it

A later answered decision that supersedes this one restores the all-packages hold for the pull requests opened after it.
