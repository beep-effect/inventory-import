---
type: Decision
title: "The model Worker uses the stage’s collector"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Follow the same rule and collector as Cloudflare telemetry"
  - "Send telemetry from previews too"
  - "Defer the model exporter"
recommended: "Follow the same rule and collector as Cloudflare telemetry"
answer: "Follow the same rule and collector as Cloudflare telemetry"
governs:
  - packages/infra/src/StagePlan.rules.ts#telemetryFor
  - packages/infra/src/StagePlan.rules.ts#modelCollectorFor
  - packages/infra/src/Inventory.stack.ts
  - packages/infra/test/StagePlan.test.ts
---

Staging and production export when a collector address is configured. The model Worker receives the same collector
and authorization header as the site. Preview traffic stays out of the collector. Local telemetry can be started
explicitly for a development session.

[Original answer in the fourth round of move 2](../DECISIONS.md#2026-11-26--move-2-fourth-round-the-deploy-token-the-deploys-wait-telemetry-the-harness-test)
