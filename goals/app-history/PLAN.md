---
type: Plan
title: "app-history, plan"
description: The app repository slice, draft previews and publication, GitHub export, and the workflow definition adapter.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The [builder-runtime brief](../../explorations/builder-runtime/BRIEF.md#map)
sets the scope and places this goal before `app-sandbox` and `kit-description`.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Define `AppId`, `AppVersion` and `AppBranch`, then the `AppRepository` Effect service. Wire the Artifacts binding into the preview stack, using `Inventory.stack.ts` as the precedent. | An integration test creates one repository per test app, commits a checked workflow definition and reads the definition back by version. | `workflow-table` | in progress |
| 2 | Add draft branches and branch previews. Merge a draft to publish and revert to an earlier app version. | A preview walk observes the draft and published versions and verifies that the test records survive the revert. | 1 | in progress |
| 3 | Export the repository to a GitHub mirror, using `GitHub.stack.ts` as the integration precedent. | The mirror contains the requested history. The test app continues to read and write through Artifacts. | 1 | in progress |
| 4 | Add an Artifacts-backed adapter for the existing `WorkflowDefinitions` contract. | The adapter passes the shared contract checks and a pinned read still returns an earlier definition after a newer one is saved. | 1 | in progress |

## Workers plan check

On 2026-12-14, a Cloudflare `GET /accounts/{account_id}/subscriptions` for the repository's preview and test
account returned `workers_paid` with state `Paid`. That subscription listed Artifacts storage and operations.
[Operations](../../docs/operations.md#which-account-a-command-reaches) identifies this account as the preview and test
target. The isolated staging account's subscription remains unconfirmed. The check made no billing or account changes.

## Current state

The first live walk on 2026-12-15 created synthetic app repositories under the preview account’s
`inventory-history-test` namespace (prefix `history-d4735d1b`). The private GitHub fixture
`kriegcloud/inventory-history-d4735d1b` received the draft and main refs. A later Artifacts write left the
mirror unchanged. Git also exported the remote HEAD alias. The follow-up restricts export to main and drafts.
The inventory stack binds a separate namespace per PR. No production or billing changes.
