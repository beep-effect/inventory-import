---
type: Decision
title: "The infrastructure stack owns the shared database"
date: 2026-11-27
state: answered
chose: benjamin
asked: dialog
options:
  - "Declare the database in the infrastructure stack"
  - "Declare the database in the model app"
recommended: "Declare the database in the infrastructure stack"
answer: "Declare the database in the infrastructure stack"
governs:
  - apps/model/src/Database.layer.ts
  - apps/model/src/Bindings.rules.ts
---

The infrastructure stack declares one database and supplies its binding to both Workers. The model app consumes that binding.

[Original choice](../DECISIONS.md#2026-11-27--move-2-after-the-third-round-the-deploy-token-the-databases-home-host-06)
