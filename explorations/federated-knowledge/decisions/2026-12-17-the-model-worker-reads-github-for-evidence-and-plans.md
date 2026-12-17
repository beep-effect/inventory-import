---
type: Decision
title: "The model Worker reads GitHub for evidence, probes and plans"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces#4
options:
  - "Model Worker reads GitHub"
  - "Site Worker reads, passes in"
  - "Leave unread until goal 3"
recommended: "Model Worker reads GitHub"
answer: "Model Worker reads GitHub"
governs:
  - packages/knowledge/host/src/EvidenceReader.adapter.ts
  - packages/knowledge/host/src/KnowledgeGitHub.config.ts
  - packages/knowledge/host/src/PlanSteps.adapter.ts
  - packages/knowledge/host/src/ProbeReader.adapter.ts
  - apps/inventory/src/server/Knowledge.layer.ts
  - apps/model/src/Bindings.rules.ts
  - apps/model/src/Knowledge.host.ts
  - packages/infra/src/Inventory.stack.ts
---

# The model Worker reads GitHub for evidence, probes and plans

## Question

`OpenEvidence` returns an excerpt of a cited pointer, `GetPulse` counts the steps of active goals' plans, and the
`Propose` route refuses an unreadable pointer with `EvidenceNotFound`. Each needs a reader for git, GitHub and
`PLAN.md`. [The architecture](../design/01-architecture.md) names those sources but not which Worker reads them.
Step 3 left `EvidenceReader` and `PlanSteps` on the deployed model Worker refusing with a clear reason.

## Answer

Model Worker reads GitHub. I chose; the agent recommended the same. Step 4 builds the GitHub-backed
`EvidenceReader`, `PlanSteps` and `ProbeReader` in the model Worker, beside the `Propose` route, with a read-only
GitHub credential the agent mints and keeps in 1Password. The model Worker stays self-contained, and the hourly
recheck reads the same way.

- **Rejected: Site Worker reads, passes in.** More round trips, and the recheck would still need a reader of its own.
- **Rejected: Leave unread until goal 3.** `OpenEvidence` and the pulse would refuse until `apps/knowledge`, and
  `Propose` could not check `EvidenceNotFound` in step 4.

## How to reverse

Record a new decision that moves the readers; the ports stay the same, only their adapters move.
