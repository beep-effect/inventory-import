---
type: History
title: App history provider walk
description: Tests of isolated Cloudflare Artifacts repositories, previews, publication, revert and GitHub export.
---

# App history provider walk

The first live walk on 2026-12-15 created synthetic app repositories under the preview account’s
`inventory-history-test` namespace (prefix `history-d4735d1b`). The private GitHub fixture
`kriegcloud/inventory-history-d4735d1b` received the draft and main refs. A later Artifacts write left the
mirror unchanged. Git also exported the remote HEAD alias. The follow-up restricts export to main and drafts.
The inventory stack binds a separate namespace per PR. No production or billing changes.

## Provider walk on 2026-12-15

[PR 1795](https://github.com/beep-effect/inventory-import/pull/1795) carries the implementation and
[focused test](../../../packages/infra/test/AppHistory.test.ts). The test uses temporary bare repositories by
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
