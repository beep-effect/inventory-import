---
type: Decision
title: "The typed law's peak memory is measured on tbk-worker"
date: 2026-12-09
state: answered
decides: goals/type-aware-lint#6
chose: orchestrator
asked: delegated
options:
  - "Enough, box checked"
  - "Add a one-off CI measurement"
  - "Leave the box unchecked"
recommended: "Enough, box checked"
answer: "Enough, box checked"
---

# The typed law's peak memory is measured on tbk-worker

Benjamin delegated the night's decisions to the orchestrator (2026-12-09); the orchestrator chose the recommended
option.

## Question

[`type-aware-lint`](../../../goals/type-aware-lint/SPEC.md) asks that the law's uncached time and peak memory on a
CI runner are in its history. The time on a runner is measured: 58.2 s uncached. CI records memory per job only
(13.6 GiB across 54 processes), so the law's own peak was measured on tbk-worker: 1.6 to 1.8 GB a run, against the
1.7 GB estimate. Is that enough to check the box?

## Answer

Enough, box checked, on one condition: the goal's history and its SPEC line say plainly that the peak memory was
measured on tbk-worker, not on a runner, and why.

## Why

A number for one law on a runner would need a new CI step, which costs runner time to settle a figure tbk-worker
already gives.

## Rejected

- **Add a one-off CI measurement**: run the law alone under `/usr/bin/time -v` in a throwaway draft pull request and
  record its peak.
- **Leave the box unchecked**: keep the goal open, with the measurement as a follow-up.

## Reversing it

A new answered decision asks for the runner measurement and supersedes this one.
