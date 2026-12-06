---
type: Decision
title: "A push to a release branch keeps reading the shared cache; it neither forces nor writes"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep it reading"
  - "Force and write"
recommended: "Keep it reading"
answer: "Keep it reading"
supersedes:
  - "explorations/ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes#a release branch's push still forces and writes"
decides: goals/ci-plan#2
---

# A release push keeps reading

## Question

The forced-run decision and the goal's first SPEC said a push to a `release/**` branch "still" forces and writes the
cache. That was the agent's error: `ci.yml`'s expressions name `refs/heads/main` alone, so a release branch's push
reads and does neither. Which should it be?

## Answer

Benjamin chose "Keep it reading"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Keep it reading.** Release runs stay exactly as they are; this decision replaces that sentence of the earlier one,
  and the SPEC's acceptance line is corrected.
- **Force and write.** The four expressions gain the release ref and the environment a `release/**` policy: a second
  change to the environment, and a release run then rewrites results main's work replays.

Recommended: the first.

## Reversing it

A new answered decision; the expressions and the environment gain the release ref.
