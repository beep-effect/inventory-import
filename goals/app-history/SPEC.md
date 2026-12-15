---
type: Goal
title: "app-history"
description: Keep one app's version history in a Cloudflare Artifacts repository, with draft previews, publish by merge, and export to a GitHub mirror.
status: active
from: explorations/builder-runtime
---

# `app-history`

Seeded from the [builder-runtime brief](../../explorations/builder-runtime/BRIEF.md) after
[`workflow-table`](../workflow-table/SPEC.md) and the
[read-only Workers plan check](../../explorations/builder-runtime/decisions/2026-12-14-check-workers-paid-then-seed-app-history.md).

## Objective

Keep one Artifacts repository per app. The first slice creates an app repository, commits a checked
`WorkflowDefinition`, and reads it back at the committed version through an `AppRepository` contract. A branch
is a draft with its own preview. Merging publishes that version. Reverting app code preserves the app's records.
A customer can export history to a GitHub mirror.

## Non-goals

- Dynamic Workers, the agent-code sandbox, and the kit description. Those follow this goal in the decided order.
- Domain records, domain actions, and system-of-record design. The slice uses the workflow goal's test catalogue.
- Using GitHub as the primary history store or deploying the slice to production.

## Constraints

- Define the `AppId`, `AppVersion` and `AppBranch` schemas before the `AppRepository` service and its adapters.
- Use the existing `WorkflowDefinitions` contract. The Artifacts-backed implementation is a second adapter.
- Validate the provider slice in the repository's preview and test Cloudflare account. The existing Workers Paid
  subscription was confirmed by a read-only lookup. See the [plan's receipt](PLAN.md#workers-plan-check).
- Use an isolated test app and keep its history within the Artifacts limits recorded in the brief.

## Acceptance

- [ ] An integration test creates a repository for a test app, commits a checked `WorkflowDefinition`, and reads the
      same definition by its committed app version. A second app has its own history.
- [ ] A preview walk shows a draft branch at its own preview, then verifies that merging publishes its version.
      A revert changes the app version served and preserves the counts and values of its test records.
- [ ] An export test verifies that the GitHub mirror contains the requested app history and that reads and commits
      continue to use Artifacts.
- [ ] The shared `WorkflowDefinitions` contract tests pass against the Artifacts-backed adapter, including reads
      pinned to an earlier workflow version.

## Decisions

- [Keep app history in Cloudflare Artifacts and use GitHub for export](../../explorations/builder-runtime/decisions/2026-12-09-an-apps-history-is-kept-in-cloudflare-artifacts.md)
- [Build app history before the sandbox](../../explorations/builder-runtime/decisions/2026-12-09-the-apps-history-is-built-before-the-sandbox.md)
- [Finish a workflow on the version it started on](../../explorations/builder-runtime/decisions/2026-12-09-a-running-workflow-finishes-on-the-version-it-started-on.md)
- [Check Workers Paid read-only before seeding this goal](../../explorations/builder-runtime/decisions/2026-12-14-check-workers-paid-then-seed-app-history.md)
