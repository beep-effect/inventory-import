---
type: Decision
title: "Packets open now and goals go one in, one out"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Packets now, goals one in one out"
  - "No limit"
  - "Freeze everything new"
recommended: "Packets now, goals one in one out"
answer: "Packets now, goals one in one out"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-14-held-brief-complete-explorations-exempt-from-cap-open-versioning#the two-packet active exploration cap"
---

# Packets open now and goals go one in, one out

I chose; the agent recommended the same.

## Question

26 goals are active and `main` is red. How does new work enter? An exploration packet is documents only (research,
decisions, a brief); a goal is code and pull requests.

## Answer

A new exploration packet may open now, as documents only, and at most two new packets are open at once. A new goal
is launched only when an active goal has closed, with `bun run beep goals done <slug>` printing
`goals/<slug>: complete`. The count of active goals does not grow past 26.

## Rationale

With no limit the count keeps climbing while `main` is being repaired. A freeze on everything new also holds the
research, which needs no green `main` and no lane that builds.

The two packets open on 2026-12-08 are [verification-ladder](../../verification-ladder/README.md) and
[builder-runtime](../../builder-runtime/README.md).
[Versioning](2026-12-08-the-third-packet-is-versioning.md) opens when one of them graduates, is parked or is
dropped.

## How to reverse

A new decision that sets another number, or none.
