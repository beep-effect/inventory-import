---
type: Decision
title: "Five cases over two weeks before the loop opens a pull request"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#1
options:
  - "5+ cases over 2+ weeks"
  - "10+ cases"
  - "5+ cases, two runs agree"
recommended: "5+ cases over 2+ weeks"
answer: "5+ cases over 2+ weeks"
---

I chose the bar the agent recommended. Before the loop opens a pull request, it must show the same failure in at least
five reworked or reverted sessions, spread over at least two weeks. It states that count with how many cases it could
not judge.

There is no replay runner yet (a non-goal of [agent-loop](../../../goals/agent-loop/SPEC.md)), so the bar is counts.
The two-week span filters out one bad day. Ten cases would rarely fire with one repository enrolled. Requiring two runs
to agree would delay each pull request by a week.
