---
type: Decision
title: "Which storage design to test for enterprise directory provisioning"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Isolated auth-store trial"
  - "Whole-app database trial"
  - "Keep D1, defer SCIM"
recommended: "Isolated auth-store trial"
answer: "Isolated auth-store trial"
---

# Which storage design to test for enterprise directory provisioning

**Question.** The pinned SCIM plugin needs native interactive transactions. Inventory shares its D1 auth and membership tables across two Workers, and catalog history references those membership IDs. Which boundary should the first database trial exercise?

**Recommendation.** Use synthetic data to trial a transactional Better Auth store alongside D1. Evaluate PostgreSQL through Workers with an Alchemy-managed test configuration. Keep stable actor IDs and prove the authority for current membership on both Workers. A directory event must durably record its effect and survive retries. Authorization must refuse a removed member even while a projection is behind. A split-store design fails this trial if a subsequent operation can still use the revoked grant, if a restart loses an update, or if local catalog attribution cannot resolve its legacy member. Chargeable resource creation and any production data move are separate steps.

**Alternatives.** A whole-app trial keeps SQL foreign keys in one database but includes every inventory adapter, migration, seeded dataset and Worker binding. The decided Access model still owns membership. Keeping D1 for this phase permits personal sign-in work and defers SCIM and transaction-dependent SSO flows until there is a supported database.

**Evidence.** No production row count is needed to decide which synthetic trial to run. A separate decision and measured upgrade rehearsal are needed before moving any existing records. [Access baseline](../research/01-current-access.md) · [SCIM transaction requirements at the application pin](https://github.com/better-auth/better-auth/blob/v1.7.29/docs/content/docs/plugins/scim/index.mdx) · [Alchemy Drizzle and Neon example at the vendor revision](https://github.com/alchemy-run/alchemy/blob/3b8fa1b818478622481fc49d2e8fe038bdef7fc8/examples/cloudflare-neon-drizzle/src/Db.ts)

**Reversal.** If the trial fails its access, transaction or migration checks, use its measurements to revisit the store boundary before committing either stack to customer data.

**Answer.** Benjamin chose the recommended isolated auth-store trial. The trial uses synthetic records, keeps D1 product history and tests revocation in both Workers. Selecting the trial establishes its scope. Adoption of a database and migration of customer records depend on its results.
