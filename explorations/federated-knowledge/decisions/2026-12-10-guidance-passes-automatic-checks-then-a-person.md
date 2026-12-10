---
type: Decision
title: "Guidance passes automatic checks and then waits for a person, until the eval says otherwise"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Cascade ending in a person"
  - "Person accepts everything"
  - "Write, review within a day"
  - "Automatic gate only"
recommended: "Cascade ending in a person"
answer: "Cascade ending in a person"
---

# Guidance passes automatic checks and then waits for a person, until the eval says otherwise

I chose; the agent recommended the same.

## Question

I asked of the rule that a person accepts guidance before agents load it: "Do we think or know they are right?"
[Research 28](../research/28-lane-muse-evidence-and-an-eval-for-gating.md) and
[research 29](../research/29-lane-gemini-is-gating-known-or-argued.md) looked independently. Both found no study
that compares a person's acceptance before load with
free writes reviewed afterwards. Until our own eval runs, which rule does the design hold for guidance
(instruction files, skills, standards)?

## Answer

A cascade that ends in a person. Automatic checks come first: lints, path and permission checks, and a replay of
held-out checks. They may reject a change or pass it up. They never accept one. What survives waits for my
accept. The design marks this rule as argued with indirect evidence, not known, and
[the eval](2026-12-10-the-gating-eval-runs-offline-then-live.md) settles it.

## Rationale

"Human time is the most expensive." The checks spend none of mine on what a machine can refuse. Research 29
reports the indirect evidence pointing both ways: in one field study mechanical gates caught 0 of 62 bad
revisions while the person vetoed 2 of 6, and reviewers at volume approve wrong items often. So the person stays
in the path and sees less. I have not opened the studies research 29 cites; the numbers are that lane's.

## Rejected options

- **Person accepts everything**: the queue grows with every session and dreaming pass.
- **Write, review within a day**: a wrong or injected instruction steers sessions until I see it, unmeasured.
- **Automatic gate only**: judgment errors no check can test get through.

## How to reverse

A new decision, when the eval's result is in.
