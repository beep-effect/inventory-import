---
type: Decision
title: "Preview and staging get one operator kept in 1Password"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - apps/inventory/cli/src/commands/Seeds/Seed.command.ts
  - apps/inventory/cli/src/commands/Seeds/SeedProvisioning.service.ts
  - packages/infra/src/GitHub.stack.ts
  - packages/infra/src/internal/authIntegration.ts
  - packages/infra/src/Inventory.stack.ts
  - packages/tooling/tool/cli/src/commands/Ci/Ci.task.ts
options:
  - "One 1Password operator"
  - "Seed the trial's two accounts"
  - "No founding until move 9"
recommended: "One 1Password operator"
answer: "One 1Password operator"
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-16-preview-and-staging-bind-the-auth-trials-operator-list"
---

Asked as move 6's seeds slice opened, after the founding slice was built.

**Question:** I chose that preview and staging bind the auth trial's operator list, "from the same 1Password secret"
([the earlier answer](2026-12-16-preview-and-staging-bind-the-auth-trials-operator-list.md)). There is no such
secret. The trial's list is two made-up addresses written in its workflow, and those accounts exist only while a
trial run seeds them with random passwords. On preview and staging nobody could found the 2 seeded organizations; for
example, `org_prairie` with Dana as first admin. Who is the named operator there?

**Answer:** I chose one operator kept in 1Password; the agent recommended the same.

- The post-deploy seed command makes one operator account on each of preview and staging.
- Its address and a generated password are kept in 1Password, never in a seed file.
- Its address is bound as `AUTH_OPERATOR_EMAILS` on both Workers of the stage.
- The seed founds both seeded organizations through the model as that operator. People already stored stay as they
  are until the seed adopts them.

**Why:**
- No password is in a seed file, the reason a seeded operator was rejected before.
- Journeys on preview and staging exercise the model's people.
- Rejected, the trial's two accounts seeded by `accounts.sql`: a password hash in a seed file names an operator.
- Rejected, no founding until move 9's CLI: people on those stages stay on the old path and the model goes unexercised.
