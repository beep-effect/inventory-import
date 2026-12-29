---
type: Decision
title: "The Fallow reviews stay out of the three minutes"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/back-pressure#6
options:
  - "Leave the reviews out"
  - "Count the reviews"
recommended: "Leave the reviews out"
answer: "Leave the reviews out"
---

# The Fallow reviews stay out of the three minutes

## Question

Benjamin had just chosen that
[the three minutes cover only what can answer early](2026-12-29-the-three-minutes-cover-only-what-can-answer-early.md).
That question gave him a wrong fact, so he was asked again the same day with the right numbers.

It had said that the 119 late mistakes left out of the 3-minute target come from tests, builds and package lint. In
fact 88 of them come from the two Fallow code reviews (73 from the similar-code review, 15 from the Fallow audit) and
31 from tests, lint and proofs. All of these run only in CI today.

It matters to the result. Without the Fallow reviews nine in ten are read in time: 617 of 683 (90.3%), by two
mistakes. With them it is 617 of 771 (80%), and the target is missed.

Should the Fallow reviews count towards the 3 minutes?

## Answer

Benjamin chose "Leave the reviews out"; the agent recommended the same (dialog, 2026-12-29).

The rule he had just chosen stays: only checks that can answer before a push count. The Fallow similar-code review and
the Fallow audit are left out of the 90th percentile, and their share is still printed beside the number.

## Rationale

In December the edit checks were already over their memory limit, and a quick local look cannot find every similar
function. The cost is that agents keep learning of these findings only from CI.

"Count the reviews" would count a Fallow finding first read in CI as too late. The target would then be missed today,
and the goal would stay open until most of these findings are caught before a push. That means building an earlier
review that fits the memory limit, which has not been shown to be possible.

## How to reverse it

A new decision that counts the Fallow reviews towards the 3 minutes, written before the goal's closing measurement is
read.
