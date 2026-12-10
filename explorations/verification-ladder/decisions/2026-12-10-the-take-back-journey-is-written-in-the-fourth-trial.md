---
type: Decision
title: "The take-back journey is written in the fourth trial"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, with the fourth trial if it runs"
  - "Next time take-back changes"
  - "Now, as its own small PR"
recommended: "Yes, with the fourth trial if it runs"
answer: "Yes, with the fourth trial if it runs"
---

# The take-back journey is written in the fourth trial

I chose; the agent recommended the same.

## Question

The verify-import skill's feature map names "Take back an import" as the one feature with no journey: it is driven
by hand. Is a take-back journey added now, one that confirms an import, takes it back, and checks that every record
is gone and the take-back recorded?

## Answer

Yes, written as part of the [fourth trial](2026-12-10-a-fourth-trial-stops-a-take-back-midway.md), which already
drives a take-back on a stack. It follows `import-sample`: a command under `apps/inventory/cli`'s journeys, its
rules and their tests, and the skill's feature map points to it.

## Rationale

The fourth trial has to start a take-back on a running stack and read what is stored, which is most of a journey.
Writing it there costs little more and leaves the skill's map with no feature driven by hand.

## How to reverse

A new decision that moves the journey to its own pull request, or leaves the feature driven by hand.
