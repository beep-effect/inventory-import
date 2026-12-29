---
type: Decision
title: Hosted import checks wait for deployments to resume
date: 2026-12-22
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake
options:
  - "Keep them open until hosting resumes"
  - "Accept proof on the local stack"
  - "Local proof for history only"
recommended: "Keep them open until hosting resumes"
answer: "Keep them open until hosting resumes"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-29-the-uptake-needs-nothing-deployed"
---

# Hosted import checks wait for deployments to resume

## Question

What should count as proof for web-14, catalog-43, host-25 and web-35 while
[deployments are off](../../check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md)?

## Answer

Benjamin kept the original [inventory requirements](../../../goals/alchemy-domain-uptake/INVENTORY.md)
for all four items.

- For web-14, measure the time from refreshing Review to seeing the first row on a preview
  and compare it with the earlier time.
- For catalog-43, host-25 and web-35, confirm an import on the model before the deployment
  that adds ImportHistory. After the deployment, read that import in the history on the stage.

Local runs can test the implementation. They leave these four requirements open.
The rest of [the goal](../../../goals/alchemy-domain-uptake/PLAN.md) continues.
It cannot close until deployments resume and the hosted checks pass.
