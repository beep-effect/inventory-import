---
type: Decision
title: "A separate application hosts the model Worker"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "A second application for the model Worker"
  - "A second entry inside the site"
  - "A host package"
recommended: "A second application for the model Worker"
answer: "A second application for the model Worker"
governs:
  - apps/model/src/ModelWorker.main.ts
---

The infrastructure stack declares the model Worker and binds it to the site. The separate application owns its composition.

[Original choice](../DECISIONS.md#2026-11-26--move-2-opens-the-pin-and-where-its-code-lives)
