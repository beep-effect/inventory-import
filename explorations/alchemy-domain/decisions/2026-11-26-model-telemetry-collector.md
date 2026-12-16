---
type: Decision
title: "The model Worker shares the site telemetry destination"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Use the same stage rule and collector as the site"
  - "Include previews"
  - "Defer the model exporter"
recommended: "Use the same stage rule and collector as the site"
answer: "Use the same stage rule and collector as the site"
governs:
  - apps/model/src/Telemetry.layer.ts
---

Staging and production send telemetry when the environment supplies a collector. Preview stages do not export.

[Original choice](../DECISIONS.md#2026-11-26--move-2-fourth-round-the-deploy-token-the-deploys-wait-telemetry-the-harness-test)
