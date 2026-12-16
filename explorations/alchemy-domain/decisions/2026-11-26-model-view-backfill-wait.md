---
type: Decision
title: "Deploy jobs allow time for model view backfills"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Give deploy jobs 45 minutes"
  - "Shorten the backfill timeout to about 12 minutes"
  - "Keep both timeouts unchanged"
recommended: "Give deploy jobs 45 minutes"
answer: "Give deploy jobs 45 minutes"
governs:
  - apps/model/src/BackfillWait.data.ts
---

A deployment can report which fills are still running when the platform wait expires. The job needs time for the deployment steps around that wait.

[Original choice](../DECISIONS.md#2026-11-26--move-2-fourth-round-the-deploy-token-the-deploys-wait-telemetry-the-harness-test)
