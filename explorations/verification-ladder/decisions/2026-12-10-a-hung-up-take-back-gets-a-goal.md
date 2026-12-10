---
type: Decision
title: "A take-back cut off between its two writes gets a goal"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Seed a small goal to close the gap"
  - "Only a slow test, leave the hang-up"
  - "Leave it"
recommended: "Seed a small goal to close the gap"
answer: "Seed a small goal to close the gap"
---

# A take-back cut off between its two writes gets a goal

I chose; the agent recommended the same.

## Question

Trial 4 ([report 05](../research/05-trial-4-a-take-back-stopped-midway.md)) stopped a take-back partway three ways
in the real Workers runtime; D1's batch held every time. One defect was found: a take-back writes to the model first
(about 5 s for 155 items) and then to D1 in one batch. When the person's request is cut off between the two, the
model holds the import taken back while the stored records still hold 155 items imported. Nothing reaches Activity
or the logs, the screen shows an import that looks whole, and only a second press of Take back brings the two
together. What should happen?

## Answer

The packet seeds a small goal to close the gap: the Result step says when a take-back did not finish, or the two
copies are brought back into agreement without a second press. The goal first shows what a person can do to an
import while the copies disagree (reopen, confirm again, import again), and then chooses between saying it and
mending it. Its brief goes to Benjamin before the goal is seeded.

## Rationale

The person is the one who is misled: the screen shows an import that looks whole while the model has dropped it,
and nothing records the failed press. A slow test would keep D1's write whole but leave that silence. Leaving it
relies on the person pressing again with no reason to.

## How to reverse

A new decision that leaves the gap with a test only, or records it as accepted.
