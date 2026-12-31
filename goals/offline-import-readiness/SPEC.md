---
type: Goal
title: Offline import readiness
description: Open a real CSV or workbook offline, keep saved work across updates and storage trouble, measure what a browser can hold, and only then offer it.
status: active
from: explorations/local-first-import
carriedFrom: goals/offline-import-sharing
---

# Offline import readiness

Benjamin chose [all three local-first goals, in order](../../explorations/local-first-import/decisions/2026-12-29-all-three-local-first-goals-are-built-in-order.md). This is the third. The [plan](PLAN.md) says what each step changes, what it waits on and which steps can start now. Everything runs locally on synthetic data and nothing is deployed.

Today the offline page accepts one file: the 25-row clean sample, or a copy with its `sku` heading renamed. This goal opens it to the operator's own CSV or XLSX. It also settles what happens to a saved draft when the app is updated, the disk is full or the browser has cleared its storage.

## Objective

An operator prepares a browser, loses the connection and opens any CSV or XLSX that the online import would read. A workbook with several sheets asks which one. A file that cannot be read is refused with the reason the online import gives, and another can be chosen at once.

A draft saved by an earlier build opens in a later one. When a draft cannot be opened, the screen says what happened, whether the work is still on the device and what the person can do. Work is never cleared without a word, and private tables are never dropped to get going again.

The size of file this holds for is measured, with a command that repeats the reading. The offer comes last.

## Non-goals

- No second reader and no limits of its own for offline files. The online limits change in one way: [an import takes 3,000 rows at most](../../decisions/2026-12-31-an-import-takes-3000-rows.md), online and offline.
- No new import rule. Matching, the five outcomes, comparisons, sharing and Confirm stay as the two earlier goals leave them.
- No second offline draft beside the first.
- No recovery of a draft from the server before it was shared, and no download of a locked draft. Neither has been decided.
- No background installation of a new build. A new build still arrives when the operator prepares online.
- No hosting, no hosted trial, no costs and no physical devices. The readings hold for the machine and browser they name.
- No Items reads or item edits offline.

## Constraints

- The offline path uses [the same reader and limits](../../packages/catalog/domain/src/Reading/Spreadsheet.rules.ts) as the online one: 10 MiB for a CSV, 3 MiB for a workbook and 64 MiB for a workbook once inflated. [Staging](../../packages/catalog/domain/src/Staging/Staging.rules.ts) adds 3,000 rows, 200 columns and the length of headings and cells.
- Browser migrations are [append-only](../../packages/catalog/local/src/internal/migrations.ts). One that `main` holds is never edited.
- A failed migration or an incompatible shell locks the database for recovery and [never drops private tables](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md).
- When storage is full, the worker discards the engine without copying anything more, deletes [a reserve kept for this](../../decisions/2026-12-30-a-reserve-is-given-up-first-when-the-disk-is-full.md), opens the last saved state and tries the save once more. The copied inventory stays. A storage error never uploads the file.
- "Saved" is said only after the commit. An unsaved edit is shown as unsaved, blocks sharing and Confirm, and is warned about before leaving. Where storage is unavailable, the screen points to the online import.
- A demo or impersonated session [does not prepare a browser in this first rollout](../../explorations/local-first-import/decisions/2026-12-21-offline-entry.md).
- Preparing online reports what is available before anybody relies on it.
- The online import keeps working when offline access is off, refused or broken.
- Logs, readings and histories hold counts, sizes, times and states. They never hold a SKU, a cost, a cell value or a person.
- [Commands only](../../docs/standards/commands-only.md), [schema first](../../docs/standards/schema-first.md), pinned versions and synthetic data.

## Acceptance

`bun run beep app journey offline-import-readiness` is the journey step 9 adds. Where an item names a test instead, the plan's step names the package that holds it.

- [ ] A CSV that is not the sample, and a workbook with one sheet, open offline from a closed browser and reach Review. Their rows equal those of the online import of the same file, and with a verified copy of the inventory so do the five counts. Seen on screen in the journey.
- [ ] A workbook with two sheets that have rows [asks which one to read](../../decisions/2026-12-29-an-offline-workbook-asks-which-sheet-to-read-first.md) before a draft is saved. It shows both with their row counts, marks the app's suggestion, and reads the one the operator presses. The sheet read is named with the draft. Seen on screen in the journey.
- [ ] Offline and online give the same table, notes and refusals for every case of the reader's CSV and workbook corpora. Proved by tests in `packages/catalog/web/`.
- [ ] A file over its limit, a damaged workbook and a file with no rows are each refused with their reason, also when the tab closed during the read. Another file can then be chosen without preparing again. Seen on screen in the journey.
- [ ] A database written by each earlier browser migration opens in the current build with its file, column matches, edits, Undo and Redo unchanged. Proved by the local package's tests and repeated in the browser by the journey.
- [ ] A build older than the stored data changes nothing. It says that the work was saved by a newer version and is still on the device. The newer build then opens it. Proved by the driver's and the local package's tests, and seen on screen in the journey.
- [ ] A failed migration, a database that cannot be opened and a stored draft that cannot be read each have their own words, and each says that the work is still there. Retrying does no harm. Proved by tests, and seen on screen for the failed migration.
- [ ] When the disk is full, the last save stays, the unsaved edit stays on screen, and the reserve is used before the person is asked to free space. A refused edit never appears later as saved, and Retry works. With no reserve left, the last save can still be read, also after a reload. Proved in the browser by the journey.
- [ ] A disk that is full before the first save of a file keeps no half draft, and the file can be chosen again. Proved by the journey.
- [ ] When the browser cleared the draft and its record of the draft remains, the screen says that the draft is gone and that the server has no copy of unshared work. The person acknowledges it and can choose a file. Where the draft had been shared, it leads to the shared import. Seen on screen in the journey.
- [ ] The prepare screen and the file choice say, before a file is chosen, that the browser can clear a draft that has not been shared, and to keep the original file. Seen on screen in the journey.
- [ ] A tab closed during a save, two open tabs and a change of owner during a large first save leave either the draft before or the draft after, never a part. Proved by the journey.
- [ ] One draft revision is reviewed at most once for its comparison keys, however many rounds run. Proved by a test that counts reviews.
- [ ] `history/` holds the readings of [the plan's table](PLAN.md#what-is-measured), with the browser, the machine, the file sizes and the command. Where a file within the reader's limits cannot be held, Benjamin has said what the operator is told, before the offer.
- [ ] The ordinary build has [an offline entry at Import behind a server setting that is off by default](../../decisions/2026-12-29-offline-import-is-offered-in-the-normal-app-off-by-default.md). With the setting off, no entry is shown. With it on, an operator who did not opt in stores nothing on the device. Proved by the journey.
- [ ] The offer is made [in Chromium browsers only](../../decisions/2026-12-29-offline-import-is-offered-in-chromium-browsers-only.md). Any other browser says that the online import works, and stores nothing. Proved by a test of the browser check, and seen on screen.
- [ ] `bun run beep app journey import-sample`, `offline-import-draft`, `inventory-comparison-feed` and `offline-import-sharing` still pass.
- [ ] The storage, upgrade and ownership drills pass 20 recorded runs on one unchanged commit. They may run back to back. A failed run is recorded with its cause and the count starts again.
- [ ] `bun run beep goals done offline-import-readiness` prints `goals/offline-import-readiness: complete`.

## Open questions

None. Benjamin answered the packet's three questions on 2026-12-29. The answers are the last three of the decisions he chose, below. If a file within the reader's limits cannot be held, what the operator is told is a new question for him.

## Decisions

Benjamin chose:

- [Opt in for one browser and organization](../../decisions/2026-12-21-offline-access-opt-in.md)
- [Start a new file offline, a CSV or an XLSX, and confirm online](../../decisions/2026-12-21-offline-import-scope.md)
- [Compare with the complete inventory a member may see](../../decisions/2026-12-21-offline-inventory-comparisons.md)
- [Share the draft on reconnect](../../decisions/2026-12-21-offline-draft-sharing.md) and [keep the device's copy until its import is confirmed](../../decisions/2026-12-29-the-device-keeps-a-shared-draft-until-its-import-is-confirmed.md)
- [Take back an unsent choice on the device](../../decisions/2026-12-21-offline-undo.md)
- [Clear a removed member's local work](../../decisions/2026-12-21-offline-membership-removal.md), [lock it when the permission window ends](../../decisions/2026-12-21-offline-permission-window.md) and [keep it read-only after a change to viewer](../../decisions/2026-12-21-offline-role-change.md)
- [Keep 8 MB in reserve and give it up first when the disk is full](../../decisions/2026-12-30-a-reserve-is-given-up-first-when-the-disk-is-full.md)
- [Offer it in the normal app, off by default](../../decisions/2026-12-29-offline-import-is-offered-in-the-normal-app-off-by-default.md)
- [Offer it in Chromium browsers only](../../decisions/2026-12-29-offline-import-is-offered-in-chromium-browsers-only.md)
- [Ask which sheet of a workbook to read first](../../decisions/2026-12-29-an-offline-workbook-asks-which-sheet-to-read-first.md)

The agent chose these under his delegation, and he [confirmed them with the brief](../../explorations/local-first-import/decisions/2026-12-21-brief-confirmed.md):

- [Show offline counts as provisional and mark a missing comparison](../../decisions/2026-12-21-offline-provisional-review.md)
- [Acknowledge a save after its commit and preserve work on a storage failure](../../decisions/2026-12-21-offline-save-failures.md). Its rule on what to release first is replaced by the reserve above. The rest stands
- [One worker owns the database and upgrades it before accepting work](../../explorations/local-first-import/decisions/2026-12-21-worker-ownership.md)
- [Open the app from an explicitly prepared shell](../../explorations/local-first-import/decisions/2026-12-21-offline-entry.md)
- [Prove the local CSV first and gate general availability on the later proofs](../../explorations/local-first-import/decisions/2026-12-21-first-slice.md)

The orchestrator chose this one, and Benjamin has not confirmed it:

- [Let a prepared browser finish its draft when offline import is off](../../decisions/2026-12-31-a-prepared-browser-may-finish-its-draft-when-offline-import-is-off.md)

In force for the whole repository: [no deployments until further notice](../../decisions/2026-12-24-no-deployments-until-further-notice.md) and [no goal waits for a date](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).
