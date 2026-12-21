---
type: Decision
title: "Measure one shared type checker on DankStation"
date: 2026-12-20
state: answered
chose: orchestrator
asked: delegated
options:
  - "Allow a temporary 2 GiB cap"
  - "Allow a temporary 4 GiB cap"
  - "Defer local measurement"
recommended: "Allow a temporary 2 GiB cap"
answer: "Allow a temporary 2 GiB cap"
decides: goals/back-pressure#3
---

# Measure one shared type checker on DankStation

## Question

With [the before week](../../../goals/back-pressure/history/2026-12-17-step-0-week.md) recorded, may two
sessions measure a shared type checker on DankStation?

## Answer

The coordinating agent ran the measurement with a temporary 2 GiB cap. Stop at the limit. The permanent ceiling
remains open until the measurement is available.

## Rationale

Swap was nearly full. The smaller cap bounds the experiment while two sessions exercise one server.

## How to reverse

Stop the temporary unit. Record a new decision before running continuously.
