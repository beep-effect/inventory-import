---
type: Decision
title: "The goal starts with steps 1 to 4, its first pull request"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Start steps 1 to 4 now"
  - "Hold, I start it later"
  - "Hold, and open the second packet"
recommended: "Start steps 1 to 4 now"
answer: "Start steps 1 to 4 now"
decides: goals/app-mapping-tools
---

# The goal starts with steps 1 to 4, its first pull request

## Question

The packet and the goal were merged written and not started, as
[the brief Benjamin signed](2026-12-04-the-app-mapping-tools-brief-matches.md) says: nothing is built until he says
so. Is the goal's first pull request started now? It is plan steps 1 to 4: the redactor in a foundation package,
the `@beep/app-map` package with its schemas, the guard's pure rules and the scrub check, with no browser.

## Answer

Benjamin chose; the agent recommended the same. Steps 1 to 4 are built now, in one pull request, merged through
the gate when green. Hosted CI is the check: no local check, server or browser runs for them. Step 5 and every
step after it still wait on the compute limit, which is his to lift.

## Rationale

- Hold: the goal would stay written until he started it, with nothing lost and nothing learned about the guard's
  rules.
- Hold and open the second packet: the questions of the map itself would be shaped first, before any tool that
  could answer them exists.

## How to reverse

Close the pull request of steps 1 to 4 unmerged, or revert its merge; set the four steps back to `todo` in the
goal's plan.
