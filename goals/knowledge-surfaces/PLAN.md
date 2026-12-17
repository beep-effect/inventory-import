---
type: Plan
title: Knowledge surfaces implementation plan
description: Eleven ordered tests take the WorkItem model from a passkey proof through the host, scopes, routes, CLI, MCP and recheck to staging.
---

# Knowledge surfaces implementation plan

## Launch

Benjamin approved seeding the goal on 2026-12-17
([decision](../../explorations/federated-knowledge/decisions/2026-12-17-knowledge-surfaces-is-seeded-now.md)).
Steps 1 and 2 start from `main` at once. Step 3 and later build on `@inventory/knowledge-domain` and wait for
[#2053](https://github.com/beep-effect/inventory-import/pull/2053) to merge.

## Steps

Follow the [phased plan](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md#4-goal-2s-tests-in-order)
in order; the [brief](../../explorations/federated-knowledge/BRIEF.md#appetite) estimates about five pull requests.

| # | Step | Tests | Status |
| --- | --- | --- | --- |
| 1 | Prove a passkey assertion over a ruling digest on the PostgreSQL store. A failure stops the goal for a new decision. | 1 | done [history](history/2026-12-17-step-1-passkey-proof.md) |
| 2 | Check that `toCli`, `toMcp` and any `ExternalSystem` are declared in npm beta.88. | 2 | done [history](history/2026-12-17-step-2-beta-88-blocks.md) |
| 3 | Make `packages/knowledge/host` and register the fourth model in `apps/model`: concurrent accepts, receipts after 31 days, D1 guards and redelivery. | 3–5 | done |
| 4 | Add the `knowledge:propose` and `knowledge:read` scopes and the routes on the site Worker. | 6–7 | done [history](history/2026-12-17-step-4-reads-by-organization.md), [row limit](history/2026-12-17-step-4-proposal-rows-stay-under-the-row-limit.md) |
| 5 | Build the CLI forwarded by `bun run beep knowledge` and the read-only MCP tools. | 8–9 | todo |
| 6 | Add the signing page and the hourly `ProbeRecheck.cron.ts`. | 10 | doing: the signing page and its read route built; the recheck not started |
| 7 | Deploy to staging and run T-17 and one real goal step end to end. | 11 | todo |

## Decisions

- [The goal is seeded now](../../explorations/federated-knowledge/decisions/2026-12-17-knowledge-surfaces-is-seeded-now.md)
- [The signing page is a site page with one read route](../../explorations/federated-knowledge/decisions/2026-12-17-the-signing-page-is-a-site-page-with-one-read-route.md)

## Closeout

Record hosted CI results for the eleven tests and the staging run. Once the work has merged, close the goal in its
own pull request and verify that `bun run beep goals done knowledge-surfaces` prints
`goals/knowledge-surfaces: complete`.
