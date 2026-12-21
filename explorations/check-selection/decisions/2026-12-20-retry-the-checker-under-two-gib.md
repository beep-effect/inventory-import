---
type: Decision
title: "Retry the optimized checker under 2 GiB"
date: 2026-12-20
state: answered
chose: orchestrator
asked: delegated
options:
  - "Retry under 2 GiB"
  - "Retry under 4 GiB"
  - "Keep the server stopped"
recommended: "Retry under 2 GiB"
answer: "Retry under 2 GiB"
decides: goals/back-pressure#3
---

# Retry the optimized checker under 2 GiB

## Question

After the small project passed and a second CLI request reached the [temporary limit](2026-12-20-measure-one-type-checker-on-dankstation.md),
may the corrected checker be measured again?

## Answer

The coordinating agent chose to retry under 2 GiB on DankStation after correcting library resolution and project reuse.

## Rationale

Retest at the same limit before considering a larger one. Stop the service at the cap.

## How to reverse

Stop the measurement. The permanent limit remains a separate decision.
