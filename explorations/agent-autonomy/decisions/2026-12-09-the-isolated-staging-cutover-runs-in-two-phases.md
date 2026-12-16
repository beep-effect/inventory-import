---
type: Decision
title: The isolated staging cutover runs in two phases and stops before activation
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
decides: goals/consoles-as-code#4
options:
  - "Phase it"
  - "D1 only now"
  - "Hold the cutover"
recommended: "Phase it"
answer: "Phase it"
---

# The isolated staging cutover runs in two phases and stops before activation

## Question

Benjamin named "Inventory Import Staging" as the staging account
([decision](2026-12-09-benjamin-names-inventory-import-staging-as-the-staging-account.md)). Moving staging's data into
it follows [the cutover plan](../../../goals/security-audit/PLAN.md#staging-cutover). The model-object transfer needs a
maintenance build on the legacy staging model Worker, and its procedure asks for the hosted review, the reviewed commit
and synthetic workerd results before that rollout. Activation needs the staging GitHub environment, which only the
GitHub stack's apply writes. How does the cutover run?

- **Phase it.** First, synthetic workerd results and a cutover runbook. Then quiesce legacy staging, make the final D1
  and model transfer, adopt the result into the isolated state, deploy with the retention flags, and verify sign-in,
  tenancy and imports. Stop before activation.
- **D1 only now.** Move the database alone and leave model history for later. That breaks "preserve existing staging"
  for model history unless the legacy stage keeps serving.
- **Hold the cutover.** Record the account and leave the rest for Benjamin.

## Answer

The orchestrator chose to phase it, under Benjamin's delegation. The cutover is a deploy outside production, and
phasing it keeps his [preserve existing staging](../../ideal-architecture/decisions/2026-12-04-preserve-staging-at-account-cutover.md)
decision. The limits:

- Phase 1 (the synthetic workerd results and the runbook) lands first, through the gate.
- Phase 2 starts only after phase 1's results and the hosted review are recorded, as the procedure requires.
- Nothing in the legacy staging resources is deleted: no D1, Durable Object namespace, Worker or bucket. They stay
  quiesced and in place, and their removal is Benjamin's (a hard stop).
- The cutover stops before activation. The GitHub stack's apply and setting `STAGING_DEPLOY_ENABLED` in the protected
  `staging` environment stay Benjamin's.

## How to reverse

Before activation, legacy staging still holds every record. Lift the quiesce and it serves as before.
