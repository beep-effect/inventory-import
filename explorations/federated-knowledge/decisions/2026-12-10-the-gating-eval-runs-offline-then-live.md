---
type: Decision
title: "The gating eval runs offline first, then live beside goal 3's paired run"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Two stages, offline then live"
  - "Offline stage only, for now"
  - "Two gates, live only"
recommended: "Two stages, offline then live"
answer: "Two stages, offline then live"
---

# The gating eval runs offline first, then live beside goal 3's paired run

I chose; the agent recommended the same.

## Question

"What studies & evals exist for us to get the right answer?" None compares the gates directly
([research 28](../research/28-lane-muse-evidence-and-an-eval-for-gating.md),
[research 29](../research/29-lane-gemini-is-gating-known-or-argued.md)), so
the design measures it on our own work. In what shape?

## Answer

Two stages, as research 29 designs them.

- **Stage A, offline.** 38 guidance proposals, 20 real and 18 seeded with wrong, stale or injected content, run
  through six gate designs.
- **Stage B, live.** The best three and a baseline on 30 real goal steps, beside goal 3's paired run.

The main measure is my minutes per accepted item, with a limit on how many bad items may get through. The
decision rule is fixed before the run. Research 29 estimates 150 to 260 agent sessions and two to four hours of
my time; that is an estimate, not a budget I have set.

## Rejected options

- **Offline stage only, for now**: does not measure task success or token cost.
- **Two gates, live only**: does not test signed policies or an automatic gate, which could save most of my time.

## How to reverse

A new decision that cuts Stage B, if Stage A leaves one gate standing.
