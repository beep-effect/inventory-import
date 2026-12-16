---
type: Decision
title: "Infrastructure declares the database both Workers share"
date: 2026-11-27
state: answered
chose: benjamin
asked: dialog
options:
  - "Declare the database in infrastructure"
  - "Declare it in the model app and import it into infrastructure"
recommended: "Declare the database in infrastructure"
answer: "Declare the database in infrastructure"
governs:
  - packages/infra/src/Inventory.stack.ts#inventory
---

The infrastructure stack declares one D1 database and binds it to both Workers. The model Worker does not create a separate database for authentication.

[Original decision](../DECISIONS.md)
