---
type: Decision
title: "knowledge-surfaces is seeded now, from Tests 1 and 2"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces
options:
  - "Graduate knowledge-surfaces"
recommended: "Graduate knowledge-surfaces"
answer: "Graduate knowledge-surfaces"
---

# knowledge-surfaces is seeded now, from Tests 1 and 2

## Question

The session that finished `goals/knowledge-substrate-ports` asked the orchestrator for the next lane nobody owned.
Every other substantial active goal was owned or waiting on a clock. The orchestrator asked me whether to seed
`goals/knowledge-surfaces`, the brief's second goal, and start its Tests 1 and 2 (the passkey assertion over
`rulingDigest` and the npm beta.88 block check) while `knowledge-domain` finishes in
[#2053](https://github.com/beep-effect/inventory-import/pull/2053). The orchestrator's dialog showed the
recommended label; the other labels it offered were not relayed to the lane.

## Answer

Graduate knowledge-surfaces. I chose; the orchestrator recommended the same. This lifts, for this goal, the
[brief's](../BRIEF.md#no-gos) wait for an active goal slot. Tests 1 and 2 need nothing from `knowledge-domain`;
the host package and everything after it build on `@inventory/knowledge-domain` once #2053 is in `main`.

## How to reverse

Record a new decision that pauses or drops `goals/knowledge-surfaces`.
