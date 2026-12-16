---
type: Decision
title: GitHub stack apply stays held until isolated staging cutover passes verification
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#3
options:
  - "Keep GitHub.stack.ts held until Steps 5–7 of the staging cutover pass verification"
  - "Apply GitHub.stack.ts now with --adopt (leaving STAGING_DEPLOY_ENABLED unset)"
  - "Hold GitHub.stack.ts until unmanaged live settings (auth-integration / DOCS_PUBLIC_HOSTNAME) are settled and codified first"
recommended: "Keep GitHub.stack.ts held until Steps 5–7 of the staging cutover pass verification"
answer: "Keep GitHub.stack.ts held until Steps 5–7 of the staging cutover pass verification"
---

# GitHub stack apply stays held until isolated staging cutover passes verification

## Question

`packages/infra/src/GitHub.stack.ts` was dry-run planned with the real `Inventory Import Staging` (`86180979…`) values
(`10 create, 13 update, 5 adopt, 0 replace, 0 delete`, recorded in
[step 3 history](../../../goals/consoles-as-code/history/2026-12-05-step-3-github-settings.md) and
[step 4 history](../../../goals/consoles-as-code/history/2026-12-05-step-4-preview-access.md)). Applying it would adopt
all five rulesets, add `Page Rules Write` to `ProductionDeployToken`, and write the isolated staging account credentials
into GitHub's `staging` environment (while leaving `STAGING_DEPLOY_ENABLED` unset). Should it be applied now or stay
held until the isolated staging cutover is verified?

- **Keep `GitHub.stack.ts` held until Steps 5–7 of the staging cutover pass verification.** Strictly honors
  [the staging cutover plan](../../../goals/security-audit/PLAN.md#staging-cutover) (keep GitHub pointed at legacy
  staging until continuity is verified) and avoids updating `ProductionDeployToken` prematurely.
- **Apply `GitHub.stack.ts` now with `--adopt` (leaving `STAGING_DEPLOY_ENABLED` unset).** Closes Step 3's apply early
  while keeping automatic staging deploys off.
- **Hold `GitHub.stack.ts` until unmanaged live settings (`auth-integration` / `DOCS_PUBLIC_HOSTNAME`) are settled and
  codified first.** Defers the apply until stack edits for those two items land.

## Answer

I chose to keep `GitHub.stack.ts` held until Steps 5–7 of the isolated staging cutover pass verification; the agent
recommended the same. The apply comes back for approval once isolated staging passes sign-in, tenant isolation and
existing-import checks.

## How to reverse

Approve applying `packages/infra/src/GitHub.stack.ts` with `--adopt` earlier (keeping `STAGING_DEPLOY_ENABLED` unset).
