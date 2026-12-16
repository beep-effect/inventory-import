---
type: Decision
title: "Preview and staging bind the auth trial's operator list"
date: 2026-12-16
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/infra/src/internal/authIntegration.ts
  - packages/infra/src/Inventory.stack.ts
options:
  - "The auth trial's list"
  - "A seeded test operator"
  - "No founding there until move 9"
recommended: "The auth trial's list"
answer: "The auth trial's list"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-preview-and-staging-get-one-operator-kept-in-1password"
---

Asked as move 6's founding slice was designed.

**Question:** Operators are named on the auth trial stages only. The seed founds each seeded organization through the
model as a named operator
([the seed adds people as each organization's first admin](2026-12-15-the-seed-adds-people-as-each-organizations-first-admin.md)).
Who is the named operator on preview and staging? It touches the 2 seeded organizations on each stage; for example,
the seed founds `org_prairie` with Dana as first admin.

**Answer:** I chose the auth trial's list; the agent recommended the same. Preview and staging bind the same operator
list, from the same 1Password secret, as the auth trial.

**Why:**
- The named-operator decision then holds on those stages, with no new account and no password in a seed file.
- Rejected, a test operator seeded by `accounts.sql`: a second operator identity whose password is in the seed file.
- Rejected, no founding on preview and staging until move 9's CLI: journeys there would not exercise the model.
