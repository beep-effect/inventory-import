---
type: Decision
title: "Previews and staging use an account-owned deploy token"
date: 2026-11-22
state: answered
chose: benjamin
asked: dialog
options:
  - "Use the account-owned token"
  - "Grant the production login access to the preview account"
recommended: "Use the account-owned token"
answer: "Use the account-owned token"
governs:
  - packages/infra/src/GitHub.stack.ts
  - packages/infra/src/StagePlan.rules.ts#previewTokenVariable
---

The repository stack cannot mint a token in the preview account with its production login. It reads the account-owned token and account ID from 1Password and writes the settings to the preview and staging environments. Its permissions and rotation are the account owner's responsibility.

[Original decision](../DECISIONS.md#2026-11-22--infra-previews-and-staging-deploy-with-my-own-cloudflare-token)
