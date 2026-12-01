---
type: Decision
title: "The model Worker's faults on the import's commands are typed in the catalog lane of step 6"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) empties `or-die:check`'s ledger a package a pull
request, and rewrites each `Effect.die` whose kind
[the rule](2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md) does not allow.
Six of `apps/inventory`'s are the model's Worker failing (unreachable, or a fault) on the catalog's server and member
Apis, in `apps/inventory/src/server/Models.service.ts`: the staging's send (`StageUploadOverCatalog`), the read of an
import's last change (`lastChange`), and the sends of Confirm, Take back, Reopen and Remove
(`ImportCommandsOverCatalog`). A person meets each as a 500, "Something went wrong on our side", and for Confirm and
Take back an Activity line "Import failed, nothing was written". Typing them adds a refusal to the catalog's ports
(`ImportCommands`, `StageUpload`), to `Imports.handler.ts`, to the catalog contract's endpoints and to catalog-web's
words, all held tonight by #496 and Alchemy move 3. Benjamin delegated this decision to the orchestrator (night of
2026-12-01); the orchestrator chose the recommendation. Benjamin can supersede it.

- Question: what does `apps/inventory`'s pull request do with the six?
- Answer: "Leave to catalog lane (Recommended)". `apps/inventory`'s pull request rewrites only what stays in its own
  files; the six `Effect.die` stay as they are, and the catalog/domain lane types them (one refusal the screen words
  through `sayError`) and rewrites this adapter's side with them. PLAN's step 6 names the six.
- Rejected: add the refusal across the catalog's packages in `apps/inventory`'s pull request, colliding with #496 and
  Alchemy move 3.
- Where: `apps/inventory/src/server/Models.service.ts` (`StageUploadOverCatalog`, `lastChange`,
  `ImportCommandsOverCatalog`); [reference-grade PLAN](../../../goals/reference-grade/PLAN.md), "Step 6, defects".
- Reverse: a pull request that types them before the catalog lane, once the catalog's packages are free.
