---
type: Decision
title: "Model middleware uses a shared kernel session port"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "A kernel port implemented by the access host"
  - "Build every model session layer from access in the model app"
  - "Make an exception to the package boundaries"
recommended: "A kernel port implemented by the access host"
answer: "A kernel port implemented by the access host"
governs:
  - apps/model/src/Session.layer.ts
---

A common lookup checks membership for every model. The access host supplies the implementation.

[Original choice](../DECISIONS.md#2026-11-26--move-2-third-round-the-old-table-pushed-reads-the-sessions-port)
