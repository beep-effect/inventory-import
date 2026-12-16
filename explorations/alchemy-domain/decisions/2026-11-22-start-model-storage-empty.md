---
type: Decision
title: "New model storage starts empty"
date: 2026-11-22
state: answered
chose: benjamin
asked: dialog
options:
  - "Start empty"
  - "Carry existing rows over"
recommended: "Start empty"
answer: "Start empty"
governs:
  - apps/model/src/Access.host.ts
  - apps/model/src/Catalog.host.ts
---

A fresh database starts on the new model. No migration imports legacy Durable Object state.

[Original choice](../DECISIONS.md#2026-11-22--rows-already-stored-start-empty)
