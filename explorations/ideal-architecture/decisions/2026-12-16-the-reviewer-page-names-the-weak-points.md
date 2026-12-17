---
type: Decision
title: "The reviewer page names the weak points"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Publish the table"
  - "Publish without the table"
  - "Keep three rows only"
recommended: "Publish the table"
answer: "Publish the table"
---

# The reviewer page names the weak points

## Question

A reviewer, or the agent one sends, reads this repository as a product for a team of people unless it says
otherwise. The root now has [REVIEWING.md](../../../REVIEWING.md). Should that page list what is weak today?

## Answer

Benjamin chose the first option on the agent's recommendation. The page keeps its table of weak points. Each
row has its evidence and the goal that addresses it.

## Rationale

Benjamin said the same day, in chat: "this repository is not for humans coding it is for humans operating and
agents coding". The page says so, states the claim that rests on it and says what would disprove the claim.

- A review that ran the code on 2026-12-15 found real defects, as the
  [request for verification evidence](../../../goals/verification-evidence/SPEC.md#request) records, and one
  the next day found another ([#2078](https://github.com/beep-effect/inventory-import/pull/2078)). A reviewer
  who is given the weak points with their goals can check the progress and spend the time on what is not listed.
- A page that only asked for a different yardstick would read as a request not to be marked down.
  [The onboarding decision](2026-12-16-judge-onboarding-by-a-verified-change.md) refused that for the same reason.
- Three rows would have left out the size of the app next to its machinery and the Alchemy beta. No goal
  addresses either, and both are among the first things a reviewer sees.

## Reversing it

Record a new decision that removes the table and says where a reviewer finds the open weaknesses in its place.
