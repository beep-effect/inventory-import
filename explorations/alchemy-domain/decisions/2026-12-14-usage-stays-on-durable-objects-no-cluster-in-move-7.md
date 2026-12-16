---
type: Decision
title: "Usage stays on Durable Objects and Move 7 drops the Effect Cluster migration"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#7
options:
  - "Keep Usage on Durable Objects and drop the cluster migration from Move 7"
  - "Defer Move 7 out of alchemy-domain-uptake until Effect's Cloudflare cluster adapter has a verified deployment"
  - "Widen the pin to @alchemy.run/effect-cluster and run Move 7 on the Cluster pool"
recommended: "Keep Usage on Durable Objects and drop the cluster migration from Move 7"
answer: "Keep Usage on Durable Objects and drop the cluster migration from Move 7"
---

# Usage stays on Durable Objects and Move 7 drops the Effect Cluster migration

## Question

Move 7 of [alchemy-domain-uptake](../../../goals/alchemy-domain-uptake/PLAN.md) (`host-31`, `ops-03`, `tests-37`, `usage-08`, `usage-09`) originally planned to migrate `Usage` onto `@alchemy.run/effect-cluster` (requiring widening `vendor/alchemy`'s pin, per decision 27 in [DECISIONS.md](../DECISIONS.md)). However, [the December 9 builder-runtime decision](../../builder-runtime/decisions/2026-12-09-actors-stay-the-domain-hosts-objects-and-no-cluster-yet.md) ruled that actors stay one Durable Object per model instance and `effect/cluster` is not adopted until its Cloudflare adapter has a verified deployment. `Usage` already runs on Durable Objects in `apps/model` since Move 2, and Move 7 also covers dropping the legacy `modelCall` table and adding the admin live allowance page. How should Move 7 proceed?

## Answer

Keep Usage on Durable Objects and drop the cluster migration from Move 7. Benjamin chose; the agent recommended the same. This overturns decision 27 of [DECISIONS.md](../DECISIONS.md) (`Usage` on the Cluster pool) to align with the December 9 no-cluster ruling: Move 7 drops the unused `modelCall` table and builds the admin allowance view and cron/singleton work on Durable Objects without widening `vendor/alchemy` to `@alchemy.run/effect-cluster`.

## Rationale

Reconciling `alchemy-domain-uptake` with the repository-wide no-cluster decision removes an external cluster blocker and unblocks Move 7 cleanup (`modelCall` removal and admin allowance UI) on the existing, proven Durable Objects runtime.

- **Rejected — Defer Move 7 out of alchemy-domain-uptake:** Leaves the legacy `modelCall` table cleanup and admin allowance view outside the uptake goal.
- **Rejected — Widen the pin to @alchemy.run/effect-cluster:** Contradicts the 2026-12-09 `builder-runtime` decision rejecting an unverified experimental cluster adapter on Workers.

## How to reverse

Adopt `@alchemy.run/effect-cluster` in a new decision once Effect's Cloudflare cluster adapter has a verified live deployment, and migrate `Usage` in a dedicated infrastructure goal.
