---
type: Decision
title: Include local model Worker telemetry
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Include local model
  - Keep model stage-only
recommended: Include local model
answer: Include local model
decides: goals/observability-audit
---

Should the model Worker also export when a developer names a local collector?

Benjamin chose "Include local model". Give both local Workers the explicit collector so an operator can follow a request across the binding. Hosted stages keep their existing collector selection.
