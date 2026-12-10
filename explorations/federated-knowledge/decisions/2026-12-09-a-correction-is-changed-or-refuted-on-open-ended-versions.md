---
type: Decision
title: "A correction is Changed or Refuted, on versions with a start and no end"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Open-ended, Changed or Refuted"
  - "Layered rule as written"
  - "Slice-splitting with Unknown"
recommended: "Open-ended, Changed or Refuted"
answer: "Open-ended, Changed or Refuted"
---

# A correction is Changed or Refuted, on versions with a start and no end

I chose; the agent recommended the same.

## Question

What does a correction mean when it changes a claim's dates? Version 1 says `goals/x#3` is Blocked from 1 December; on 4 December an agent proposes "it was not blocked before 3 December". Another wants to say "Cleared on 2 December only".

## Answer

A version has a start and no end. A correction says one of two things: the state changed from a time (Changed), or an earlier version was wrong (Refuted). A bounded claim such as "on 2 December only" cannot be written. Where no version applies the answer is "Not known".

## Rationale

The layered rule of the data dictionary lets a bounded Cleared hand later dates back to an older Blocked and cannot retract a wrong start date. Splitting intervals with an explicit Unknown adds states and code, and SQL:2011 defines no Unknown. The open-ended fold is a few lines under a property test ([report 07](../research/07-the-lanes-merged-and-checked.md), section 4.4).

## How to reverse

A new decision that admits bounded versions; it changes the fold and its tests, and versions already stored stay valid as open-ended ones.
