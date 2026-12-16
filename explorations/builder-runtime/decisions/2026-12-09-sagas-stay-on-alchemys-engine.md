---
type: Decision
title: "Sagas stay on Alchemy's engine"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Stay on Alchemy's engine"
  - "Effect's Cloudflare engine"
  - "Cloudflare Workflows"
recommended: "Stay on Alchemy's engine"
answer: "Stay on Alchemy's engine"
---

# Sagas stay on Alchemy's engine

I chose; the agent recommended the same.

## Question

For an app builder: which engine runs the platform's own sagas? Today the model Worker runs them on Alchemy's
Durable Object engine (`apps/model/src/ModelWorker.main.ts`, `DomainCloudflare.layerDurableObjects`).

Checked on 2026-12-09 ([report 01](../research/01-the-runtime-lane-by-lane-and-checked.md), section 2): Effect's
`Activity.retry` suspends a workflow durably only for a delay above the in-memory threshold, 60 seconds by default.
Effect's Cloudflare engine sets that threshold to zero; its package is marked experimental and says its live
deployment is not verified. The local Alchemy checkout never lowers the threshold, so a retry under a minute there
is slept in memory.

## Answer

Nothing moves. Retry schedules are added to the sagas on Alchemy's engine. A short retry is not durable there until
the threshold is lowered, which is a small change to propose upstream or to set ourselves.

## Rationale

Effect's Cloudflare engine makes every sleep durable, at the cost of moving the sagas onto a package whose APIs may
change in patch releases. Cloudflare Workflows would take the sagas out of Effect's workflow model and price them a
step.

## How to reverse

A new decision that names another engine. A saga is built with `Workflow.make` from `effect/workflow`, so its
definition does not change with the engine.
