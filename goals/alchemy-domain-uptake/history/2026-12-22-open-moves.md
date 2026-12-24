---
type: History
title: What remains after the December 22 import and access changes
description: The two open acceptance checks, seven open moves and evidence still needed after pull request 2299.
---

# What remains after the December 22 import and access changes

I read the [plan](../PLAN.md) and [inventory](../INVENTORY.md) against main at
`54686c0454535bcfb301f0df900c9553267c6e23`, which includes [PR 2299](https://github.com/beep-effect/inventory-import/pull/2299).
The new history tests below came after that revision. This review changes no status.

## Two open acceptance checks

- **Every item has a disposition.** The seven open rows contain 159 of 221 items.
  Some already have individual checks or reasons for closure in the plan. For instance,
  tests-17 is done under Done and still marked doing in the older move 3 notes.
  Match each item to its check or decision, reconcile older entries and record the remaining
  individual dispositions before closing the first [acceptance check](../SPEC.md#acceptance).
  Moves 1, 2, 7 and 12 have closed. Row 11 accounts for three completed tests and nine items
  dropped by decision.
- **Both checks pass after each move.** I found no complete set of paired results for
  `bun run check` and `bun run check:full` after each move. The partial worker run on
  `30941e941f` stopped after 156 of 284 tasks and reported two failures. Collect both commands,
  revision and result for each move from the original runs or run missing checks against the
  corresponding revisions on a worker. A passing pull request alone leaves this box open.

The other four checks have records for [catalog verification and the docs check](2026-12-21-catalog-verification.md),
[three fresh imports of 155 items](2026-12-21-move-3-readback.md) and
[coverage of the pinned exports](../INVENTORY.md#package-at-6f7c0aa-on-december-21).
The first import needed reopening after the wait for Result timed out.

## Move 3 — import writes and screens, 72 items

These are the six groups in the [move 3 work list](../PLAN.md#move-3).

1. **Memory.** The [review queue and receipt tests](2026-12-21-import-receipts.md) cover retries
   between tabs, two people and the counts after a second import. Check the remaining reaction
   failures against the model, including a held item write and the resulting counts after an edit.
2. **D1 and handlers.** The [stage and confirm checks](2026-12-21-stage-and-confirm.md) follow a
   command into the saga. [ConfirmPress](../../../packages/catalog/domain/test/ConfirmPress.api.test.ts)
   holds the writer and compares receipt reads. Reconcile the old and new handlers and refusal
   paths, including retained writes during a reload and repeated removal.
3. **Local Workers.** The [stack suite](../../../apps/inventory/test/stack/Stack.slow.test.ts)
   exercises staging and row decisions. Show the same calls failing without the model binding
   (host-14, host-17 and tests-20). Check the saga reaches completion and add the one-second
   ExpireUpload case required at move 5.
4. **Screens.** [Preloading](../../../apps/inventory/test/web/Shell/workspace.test.ts),
   [session changes](2026-12-21-review-queue-session.md) and
   [removal](../../../packages/catalog/web/test/Import/RemoveImport.test.ts) have tests.
   Keep the [HTTP decision for Confirm, Take back and Remove](../../../explorations/alchemy-domain/decisions/2026-11-29-move-3-q2-the-browser-calls-for-confirm-take-back-and-remove.md)
   when checking command settlement, rollback and reload during a write. For web-14 the
   before and after times from refreshing Review to its first row on preview are still missing.
5. **Retired paths.** Check surviving callers, ports and fixtures for catalog-06, catalog-30,
   host-19 and tests-15 and tests-16 against the [earlier review](2026-12-04-move-3-reaudit.md).
   Preserve the HTTP paths the decision retained.
6. **Whole flow.** [The local stack is the chosen host for tests-21](../../../explorations/alchemy-domain/decisions/2026-12-03-the-whole-flow-test-runs-on-the-local-stack-only.md).
   Capture the specific stack test result comparing the event, Result and paged items.
   The [December 3 staging measurements](2026-12-03-access-and-deploys.md) already cover the
   group act and cold confirmation around the rekey for host-14. The edits raised the count
   to 159. Timing the file selection does not measure a refresh on Review.

## Move 4 — Items, 12 items

The [screen and D1 record](2026-12-20-move-4-live.md) and
[60 generated edits](2026-12-21-item-prediction.md) cover live saves, retries and stale versions.
The [edit property](../../../packages/catalog/domain/test/EditItem.property.test.ts) and
[mutant definitions](../../../packages/catalog/domain/mutants/mutants.json) include the delayed read.
Record which mutations the tests catch, particularly accepting any version in tests-28.
For host-24 remove a handler in an isolated check, verify the type error and exercise the
boundary and remaining port checks. [ItemsArrival](https://github.com/beep-effect/inventory-import/blob/0c3df6cb64a1e18c8bc4b9afba1f645697cc238a/packages/catalog/web/src/Items/ItemsArrival.atoms.ts)
follows this tab's import. Check an already open Items page in another tab against the
[one-event decision](../../../explorations/alchemy-domain/decisions/2026-12-04-the-items-page-learns-of-an-import-by-one-event.md)
for web-32.

## Move 5 — uploads, suggestions, lists and history, 20 items

The [earlier review](2026-12-15-move-5-close.md) predates the
[HTTP failure and fallback stories](2026-12-21-suggestion-http.md), the
[stored allowance compatibility checks](2026-12-21-check-removal.md) and the
[receipt reads for two organizations](../../../packages/catalog/domain/test/ImportLists.api.test.ts).
The [history tests](../../../packages/catalog/domain/test/ImportHistory.test.ts) on main cover
redelivery and refusals. Check both halves of staging independently by mutation, prove a
missing reaction or outside call breaks tests-30, and check screen updates after a reconnect.
For catalog-43, host-25 and web-35, a preview must still show a confirmation made before
the deployment that adds the writer. [The original history note](2026-12-15-move-5-history.md)
describes the deployment and the limit on names recovered from old events.

### Follow-up on the memory host

On beep-worker I tested the [history changes](../../../packages/catalog/domain/test/ImportHistory.test.ts)
in `6d893ee7d4` against that same main revision. The first build stored the import, confirmation
and write without any history stream or writer. A day later on the test clock the next build
opened the same storage with the writer. It recovered the original time and counts before
the next live take-back. A separate reader resumed after cursor 2 and saw entries 3 and 4
once each under redelivery. Removing a reader after the press ended the watch with
`NotPermitted` before the completion. Another member still read the completion.

I gave the first build separate storage, resumed from zero and left the reader in the
organization in a temporary copy. All three new tests failed and the other five passed.
After restoration, all 34 tests passed in ImportHistory, ImportStatus, ImportLists and
ConfirmPress. The catalog domain type check and lint on the changed test also passed.
These runs used the in-process API. The deployment and screen checks remain open.

## Move 6 — people and departure, 34 items

[People and directory changes](2026-12-16-move-6-held-directory.md),
[repeated seeding](../../../apps/inventory/test/server/SeedPeople.slow.test.ts) and
[open status and act reads](../../../packages/catalog/domain/test/ImportStatus.api.test.ts)
cover parts of membership, isolation and removal. The stack test refuses an anonymous
role change and reads the signed-in change on the model Worker at its receipt.
Run its missing-binding control for tests-35. Check expiry without another event, the
session refresh and the open page after removal (access-15 and web-38). Reconcile access-22
through access-24 with the remaining ports, contract types and membership statements in
[the account seed](../../../apps/inventory/seeds/accounts.sql). Replaying the seed alone
leaves the SQL condition open.

[ForgetAllowance](../../../packages/usage/domain/src/Allowance/ForgetAllowance.rewrite.ts)
covers one model. The operator path, per-model rewrites, D1 cleanup, isolation of a second
organization and member API exclusions remain for ops-01 and ops-02. Exercise these on
synthetic organizations. The [decision to keep rows readable](../../../explorations/alchemy-domain/decisions/2026-12-03-a-group-s-rows-are-not-sealed.md)
rules out the proposed key shredding. Reconcile the old ops-02 wording with that decision.

## Move 8 — notices, Discord and scores, 9 items

[Channel delivery](2026-12-21-channel-delivery.md) checks retries, event keys, the disabled
adapter and tenant settings. [Discord screens](2026-12-21-discord-screen.md) were checked
with synthetic settings. The [sign-in and notices decision](../../../explorations/alchemy-domain/decisions/2026-12-14-moves-8-to-10-brief-recommendations-adopted.md)
requires a signed-in link and limits Discord to production and previews. The stage settings
for host-32 are in [PR 2275](https://github.com/beep-effect/inventory-import/pull/2275).
Spanish recovery messages on screen and a real provider callback still need evidence.

For access-25 and catalog-45, add stories for the person-added, confirmation and correction
messages, assert each recipient and event key and exercise duplicate delivery using a test
mailer. Reconcile access-26 with the no-vault decision. Check the score, unchanged guard
verdict, allowance and disabled or failed scorer together for usage-10. Catalog-47 already
has its [D1 decision](../../../explorations/alchemy-domain/decisions/2026-12-17-suggestions-stay-in-d1.md).

## Move 9 — operator and read tools, 10 items

The [operator checks](2026-12-20-move-9-merged-work.md), [founding CLI](2026-12-21-founding-cli.md),
[telemetry probes](2026-12-21-telemetry-probes.md) and [preview comment](2026-12-21-preview-readback.md)
cover the command, document, Docker and preview. [The assistant and MCP](2026-12-20-assistant-reads.md)
share two reads. Recheck the roles, external bearer, denied writes and one allowance per
request through both transports where applicable. The [MCP test](../../../apps/model/test/CatalogMcp.test.ts)
now waits for delivery. Check the six required outside clients under the
[deferral of Grafana and Events](../../../explorations/alchemy-domain/decisions/2026-12-21-defer-grafana-and-events.md).
For ops-09 the [operator-only decision](../../../explorations/alchemy-domain/decisions/2026-12-17-worker-analytics-are-the-operators-alone.md)
replaces the proposed organization panel. The analytics driver tests replay synthetic replies.
They establish no live account reading. Usage-11 is closed.

## Move 10 — history and mirror, 2 items

Move 9 comes first. Decision 55 requires both a mirror and confirmed import history per
organization. Neither host-34 nor ops-10 has its implementation on this revision.
The [vendored sources](../../../vendor/alchemy/sources.json) lack `@alchemy.run/git` and
`@alchemy.run/aws`. The [Git research](../../../explorations/alchemy-domain/research/concepts/alchemy-git.md)
flags an AWS import in an earlier version. Check the actual package graph before widening
the pin. Inventory the fields for a history entry, distinguish what persists after take-back
from whether it adds a commit, and specify the key and tenant boundary. The required checks
include a missing Worker, a local push and hash read, one write after items are stored,
the same three key fields on redelivery and a refusal across organizations.

## What must wait

- **PR 2275** carries host-32. Reconcile it with main after the December 24 census at
  00:15 UTC before its next hosted run. This date governs publication of that change.
- **Alchemy release.** The [version 11 state-store decision](../../../explorations/ideal-architecture/decisions/2026-12-10-the-off-pin-move-waits-for-a-release-that-reads-the-v11-store.md)
  holds the separate move off the pin. This goal continues on the vendor build.
  The missing Git packages are a distinct dependency.
- **Hosting.** [Preview and deployments remain off](../../../explorations/check-selection/decisions/2026-12-19-preview-and-deploys-are-off-while-the-app-is-local-only.md).
  I found no date for resumption or decision replacing web-14 timing or the pre-deploy
  import for catalog-43, host-25 and web-35. No live callback or vendor delivery was attempted.
  The older move 2 follow-up for host-07 needs a retained receipt older than 30 days.
  Its earliest usable date depends on the receipt and the continued availability of its stage.
