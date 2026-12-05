---
type: Decision
title: "The model Worker uses the Alchemy authentication service"
date: 2026-11-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Construct the Alchemy service in the model Worker only"
  - "Rebuild the site as an Alchemy Worker"
  - "Forward all sign-in requests to the model Worker"
recommended: "Construct the Alchemy service in the model Worker only"
answer: "Construct the Alchemy service in the model Worker only"
governs:
  - packages/infra/src/Inventory.stack.ts#inventory
---

The site continues handling sign-in. The model Worker constructs authentication from the same options, secret and tables, so it can recognize the session. It leaves migrations to the existing owner.

[Original decision](../DECISIONS.md)
