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
| 1 | Define `AppId`, `AppVersion` and `AppBranch`, then the `AppRepository` Effect service. Wire the Artifacts binding into the preview stack, using `Inventory.stack.ts` as the precedent. | An integration test creates one repository per test app, commits a checked workflow definition and reads the definition back by version. | `workflow-table` | done |
| 2 | Add draft branches and branch previews. Merge a draft to publish and revert to an earlier app version. | A preview walk observes the draft and published versions and verifies that the test records survive the revert. | 1 | done |
| 3 | Export the repository to a GitHub mirror, using `GitHub.stack.ts` as the integration precedent. | The mirror contains the requested history. The test app continues to read and write through Artifacts. | 1 | done |
| 4 | Add an Artifacts-backed adapter for the existing `WorkflowDefinitions` contract. | The adapter passes the shared contract checks and a pinned read still returns an earlier definition after a newer one is saved. | 1 | done |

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

## Provider walk on 2026-12-15

[PR 1795](https://github.com/beep-effect/inventory-import/pull/1795) carries the implementation and
[focused test](../../packages/infra/test/AppHistory.test.ts). The test uses temporary bare repositories by
default. A fresh `HISTORY_PREVIEW_RUN` and the preview profile's `HISTORY_PREVIEW_ACCOUNT` and
`HISTORY_PREVIEW_TOKEN` select real repositories. Set `HISTORY_TEST_MIRROR` to an empty private GitHub
repository's HTTPS Git URL to check export. Each live run retains two synthetic repositories.

- The `d4735d1b-refs` run exported only `main` at `c31a0dad16f879f3892ae74d23e5ab9143c2b14a` and
  `draft/review` at `163f9c7f7daa017207ade9eb1f65d31f0c0e1f49` to the private
  `kriegcloud/inventory-history-d4735d1b-refs` fixture. Saving and reading workflow version 3 through
  Artifacts left the mirror's refs unchanged.
- The `d4735d1b-preview` run checked the preview response's location, commit ETag and decoded definition.
  Draft review served version 2 while main served 1. Fast-forwarding published the draft commit. Restoring
  the earlier definition in a new commit served version 1 again. Both workflow run snapshots compared equal
  before and after. Publishing the stale draft failed.
- The `d4735d1b-http` run repeated the preview walk with Effect HttpClient and the shared test layers.
  Both tests passed. This run omitted the optional GitHub export.
- The second app in each run passed the same missing, refused, duplicate and pinned version checks as the
  memory store. The first app had no version 2 until its own draft was published.
- The walk used the preview account's REST and Git endpoints and the Git host's response handler.
  It did not exercise a deployed Worker or a browser. The Worker binding reader is separate. The first
  empty connectivity probe, `history-d4735d1b-a`, remains in the test namespace.
