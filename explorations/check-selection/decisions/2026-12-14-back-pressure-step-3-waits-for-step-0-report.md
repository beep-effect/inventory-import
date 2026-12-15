---
type: Decision
title: "Back-pressure step 3 waits for step 0's seven-day report"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
options:
  - "Wait for step 0"
  - "Measure, ceiling later"
  - "Authorize at 2 GiB"
  - "Authorize at 4 GiB"
recommended: "Wait for step 0"
answer: "Wait for step 0"
decides: goals/back-pressure#3
---

# Back-pressure step 3 waits for step 0's seven-day report

## Question

Step 3 of [back-pressure](../../../goals/back-pressure/PLAN.md) (`One type-check server a machine`, governed by [SPEC.md](../../../goals/back-pressure/SPEC.md) and logged under [this exploration](./2026-12-10-back-pressure-logs-its-decisions-in-check-selection.md)) requires Benjamin's authorization because running a persistent local type-check server beside active sessions goes outside the standing no-local-checks rule and needs a per-server memory ceiling. Should Step 3 wait for Step 0's seven-day report before measuring or setting a ceiling, measure now on DankStation without setting a ceiling yet, or authorize DankStation runs at 2 GiB or 4 GiB now?

(In initial round framing I recommended authorizing at 2 GiB, while the dialog presented "Wait for step 0" first as recommended.)

## Answer

Wait for step 0. Benjamin chose; the dialog recommended the same. Nothing runs locally now; Step 3 stays blocked until Step 0's seven-day pressure report lands, at which point Benjamin sets the type-check server ceiling from measured demand.

## Rationale

Step 0's full before-week numbers establish how often type-check failures actually drive late CI feedback and keep local machine compute untouched until evidence supports running a shared type-check server.

- **Rejected — Measure, ceiling later / Authorize at 2 GiB / Authorize at 4 GiB:** Each introduces local type-check daemon memory use before Step 0's baseline week is finished.

## How to reverse

Authorize the multi-session type-check server measurement on a named machine and set its memory ceiling in a new decision once ready.
