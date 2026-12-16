---
type: Decision
title: "The packet graduates now; building starts after check-footprint's open pull requests land"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Graduate now; build after check-footprint's open pull requests land"
  - "Start building now, in parallel"
  - "Wait until check-footprint is complete"
recommended: "Graduate now; build after check-footprint's open pull requests land"
answer: "Graduate now; build after check-footprint's open pull requests land"
---

# Graduate now and build after check-footprint's pull requests

## Question

`goals/check-footprint` is in flight, with open pull requests on `ci.yml` and `Ci.command.ts` and a second baseline
to measure. When does this work start?

## Answer

Benjamin chose "Graduate now; build after check-footprint's open pull requests land"; the agent recommended the
same (dialog, 2026-12-05).

The brief and the goal are written now. The first slice starts once check-footprint's open pull requests on
`ci.yml` have merged, and its second baseline is this work's "before" week. No two lanes edit one workflow at once.

## Options

- **Graduate now; build after check-footprint's open pull requests land.**
- **Start building now, in parallel.** Collides in `ci.yml`, and the second baseline would measure a moving target.
- **Wait until check-footprint is complete.** Cleanest numbers; the cancelled-run days go on until then.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one.
