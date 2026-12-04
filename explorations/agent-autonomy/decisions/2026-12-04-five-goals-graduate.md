---
type: Decision
title: "Five goals graduate: the 1Password write route, standing authority, agent sign-in, blind secret capture and consoles as code"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "All five"
  - "1 and 2 now, the rest later"
  - "1, 2 and 5"
recommended: "All five"
answer: "All five"
---

# Five goals graduate: the 1Password write route, standing authority, agent sign-in, blind secret capture and consoles as code

## Question

The inventories and the answers of 2026-12-04 sort into five pieces of work. Which graduate to goals now?

## Answer

Benjamin chose; the agent recommended the same. All five: `onepassword-write-route`, `standing-authority`,
`agent-sign-in`, `blind-secret-capture` and `consoles-as-code`. The first two are rewrites and start first; the other
three are builds, and `consoles-as-code` uses the two before it for the one-time steps a console offers only in the
browser.

## Rationale

Rejected: only the two rewrites now, and the rewrites plus `consoles-as-code`.

## How to reverse

Set a goal's `status` to `dropped` with a decision that says why.
