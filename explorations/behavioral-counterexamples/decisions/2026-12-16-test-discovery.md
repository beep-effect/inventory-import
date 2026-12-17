---
type: Decision
title: "Test discovery with a hidden change and a valid control"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Use both known cases to check the method, then require it to catch a hidden behavioral change, accept a valid control and surface an unstated assumption for a decision."
  - "Require a previously unknown defect in the unmodified repository. A planted mistake alone cannot establish that result, so the search could end inconclusively."
  - "Stop after reproducing the known cases. That keeps the first trial small and leaves discovery unproven."
recommended: "Use both known cases to check the method, then require it to catch a hidden behavioral change, accept a valid control and surface an unstated assumption for a decision."
answer: "Use both known cases to check the method, then require it to catch a hidden behavioral change, accept a valid control and surface an unstated assumption for a decision."
---

# Test discovery with a hidden change and a valid control

## Question

What would convince us the method can find a mistake its author has never seen?

## Answer

Use the race and failed notification to check the method. Then require a counterexample
for a change withheld from the search author, a correct verdict on a valid control and
an unstated assumption brought to Benjamin with an example.

## Rationale

Replaying the [public cases](../research/01-two-workflow-histories.md) alone rewards a search
tuned to known answers. Requiring a new defect in unchanged code makes the result depend
on whether that code happens to contain one within reach. A hidden change gives us a known
answer. A valid control exposes a search that objects to every unusual ordering.

## How to reverse

Set a different standard by a new decision. Report any trial that saw the hidden change
in advance as a replay and use a fresh change for another discovery claim.
