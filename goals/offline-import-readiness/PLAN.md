---
type: Plan
title: Offline import readiness plan
description: Ten steps from one local reader to a repeated local journey, each with its files, its proof, what it waits on and the traps found in the code.
---

# Offline import readiness plan

The [specification](SPEC.md) says what must be true at the end. This page is enough to start any step from a fresh clone. Its facts were read in the code on 2026-12-29 at `c91d44f296`. File names marked *new* are proposals. "Feed step" means a step of [the feed goal's plan](../inventory-comparison-feed/PLAN.md) and "Sharing step" one of [the sharing goal's plan](../offline-import-sharing/PLAN.md).

## Steps

| # | Work | Proof | Status |
| --- | --- | --- | --- |
| 0 | [Write this packet](#step-0-the-packet) | `bun run beep docs check` passes and `bun run beep docs links explorations/local-first-import` lists the goal | done |
| 1 | [One local reader for a CSV and a workbook](#step-1-the-local-reader) | The reader's corpora read the same offline and online | done |
| 2 | [The driver says why it did not open](#step-2-the-driver) | Driver tests, one for each cause | done |
| 3 | [The measuring command and the first readings](#step-3-the-first-readings) | Readings in `history/`, repeated by one command | done |
| 4 | [Saved work: schemas, contract and worker](#step-4-saved-work) | Upgrade, refusal and full-disk tests in the local package | done |
| 5 | [The page: any file, recovery and one review a revision](#step-5-the-page) | Tests for each line of the recovery table and a count of reviews | done |
| 6 | [Screens](#step-6-screens) | Component tests, then seen on screen | done |
| 7 | [The full readings and the limit](#step-7-the-full-readings) | Every row of the table of readings is filled in | done |
| 8 | [The offer](#step-8-the-offer) | Seen on screen, and a browser that did not opt in stores nothing | done |
| 9 | [The journey and the close](#step-9-the-journey-and-the-close) | 20 recorded runs and `bun run beep goals done offline-import-readiness` | doing |

## Order

Steps 1, 2 and 3 can start now and at the same time. No running lane owns the code they change. Step 4 needs 1, 2 and 3, step 5 needs 4, step 6 needs 5, step 7 needs 6, step 8 needs 7, and step 9 needs 8. No step waits for a date.

| Step | Waits on in the feed goal | Waits on in the sharing goal |
| --- | --- | --- |
| 1, 2, 3 | Nothing | Nothing |
| 4 | Nothing more, step 6 is in `main` | Step 5, which appends the fourth browser migration |
| 5 to 9 | Step 8, and [pull request 2553](https://github.com/beep-effect/inventory-import/pull/2553), the follow-up of step 7 | Step 8 |

Step 5 waited for the last step of the sharing goal for two reasons. Sharing step 7 was the last to change the page's files. And steps 5 and 6 change words that the `offline-import-draft` journey waits for, which the last steps of the feed goal and the sharing goal needed to pass. Both goals are closed, so step 5 can start.

Benjamin answered the packet's three questions on 2026-12-29, so no step waits for them. If step 7 finds that a file within the reader's limits cannot be held, step 8 waits for his answer to that.

Current blocker: none.

### Who changes which files

A file has one owner here. The others leave it alone, or change it as the last column says.

| Files | Owner | The others |
| --- | --- | --- |
| `packages/catalog/web/src/Reading/` and `packages/catalog/web/test/Reading/` | Step 1 | Never. Step 1 leaves `readLocalCsv` in place for the page, and step 5 deletes it |
| `packages/drivers/pglite/` | Step 2, then step 4 | Never |
| `apps/inventory/cli/src/commands/OfflineMeasure/` (*new*) and `Root.command.ts` | Step 3 | Step 7 extends the command, and step 4 where its full-disk proof needs it. Feed step 5 also adds a command and regenerates `docs/commands.md`. Whichever merges second merges `main` and generates it again |
| `packages/catalog/local/` | Sharing steps 2 and 5 until they are merged, then step 4 | Never |
| `apps/inventory/src/web/Offline/*.ts` | Pull request 2553, then sharing steps 6 and 7 until they are merged, then step 5 | Step 8 changes only the build and address checks |
| `apps/inventory/src/web/Offline/*.tsx`, `OfflineUpload.screen.tsx`, `OfflineReview.screen.tsx`, `UploadPicker.component.tsx` | Pull request 2553, then sharing step 7 until it is merged, then step 6 | Step 8 adds the entry to the offer |
| `OfflineComparison.rules.ts` | Pull request 2553 until it is merged, then step 5 | Never |
| `apps/inventory/vite.config.ts` | Step 5, then step 8 | Never |
| `offlineAccess.ts`, `env.d.ts`, `WorkerApp.layer.ts`, `App.layer.ts`, `Security.rules.ts`, `inventoryOffline.ts` | Feed step 5 and sharing steps 3 and 6 until they are merged, then step 8 | Never |
| Files in `Journey/`, `CiPartitions.check.ts` | Feed step 8, then sharing step 8, then step 9 | Steps 5 and 6 change the words and the refused file that `offline-import-draft` looks for, in their own pull requests. Steps 3 and 7 import from `Journey/` and change nothing there |

## What drifted since the exploration

- [The migration report](../../explorations/local-first-import/research/05-migration-and-proof.md) lists as new the browser driver, the local package, the prepared shell, the signed grant, cleanup, capture in D1 and the PostgreSQL copy. All of them exist now.
- It reads the inventory from `Item.table.ts`. The source is [`itemRow`](../../packages/catalog/host/src/ItemRow.table.ts).
- Its hosted trial, hosted costs and staged rollout are out of scope since 2026-12-29.
- It asks for "supported browsers" and "representative devices". The offline journey drives [Chromium only](../../apps/inventory/cli/src/commands/Journey/OfflineBrowser.task.ts), and nothing in the repository runs a journey in Firefox or WebKit. The WebKit run in [the worker report](../../explorations/local-first-import/research/02-one-writer.md) was a trial outside it.
- It says to respect the reader's limits. The offline page never reaches them: it accepts [only the clean sample](../../apps/inventory/src/web/Offline/Files.browser.ts), checked by size and digest. A real CSV is refused as well as a workbook.
- The save decision of 2026-12-21 says that comparison data is released first when storage is full. [The readings](history/2026-12-30-full-disk.md) showed that a full disk refuses that too, and Benjamin replaced this part with [a reserve](../../decisions/2026-12-30-a-reserve-is-given-up-first-when-the-disk-is-full.md). Nothing builds it yet.

## What a browser may already hold

| What | Where | Versions on `main` | A newer build | An older build |
| --- | --- | --- | --- | --- |
| Draft, choices, copied inventory | PGlite in IndexedDB, `private-csv-<scope>` | Three [migrations](../../packages/catalog/local/src/internal/migrations.ts): the draft, a storage probe, the copied inventory. Sharing step 5 adds a fourth | Applies the missing ones before accepting work. [Tests](../../packages/catalog/local/test/Upgrade.test.ts) keep a draft from versions 1 and 2 | Finds more versions than it knows and [refuses](../../packages/drivers/pglite/src/Database.service.ts). It writes nothing |
| The chosen file | [IndexedDB `saved-progress`](../../packages/review/src/SavedProgress/SavedFile.browser.ts) | Version 1, a Blob | Reads it as it is | The same |
| The record of prepared memberships | `localStorage`, [`inventory:private-csv-v1`](../../apps/inventory/src/web/Offline/Index.data.ts) | One shape, with no version field. Sharing step 6 adds a pause | Must decode a missing field. An unreadable record is refused, never replaced | Reads and [writes the record back](../../apps/inventory/src/web/Offline/Permission.browser.ts) at each check. Whether it drops fields it does not know has not been tried |
| Messages between tabs | [`BroadcastChannel`](../../packages/catalog/local/src/Draft.schema.ts) | `V1` | Not stored | Not stored |
| The app shell | Cache storage, one cache a build | One build at a time | Arrives only when the operator prepares online, and takes over when the old tabs are closed | An earlier cache is never deleted |

## What is found and what the person is told

"Today" is what the code does at `c91d44f296`. Steps 4 to 6 make the last column true.

| Found | Today | To be |
| --- | --- | --- |
| A database from an earlier build | Upgraded | The same |
| A database from a newer build | "This version could not open your workspace. Your saved work is still on this device." | A newer version saved this work. It is still here. Prepare online to get that version |
| A migration failed | The same words | The update did not finish, nothing changed. Retry |
| The database does not open | The same words | The saved work could not be opened. It was not changed. Retry |
| A stored draft does not decode | "Not saved. Check free space and retry. The previous save is still on this device.", on a locked page | The same as a database that does not open, and the draft is kept |
| Storage full while saving an edit | "Not saved. Check free space and retry. The previous save is still on this device." | The app gives up the reserve and tries the save once more. If that fails, today's words. The comparison stays |
| Storage full while keeping the file itself | A general storage message. Retry clears the record and the file choice returns | The file was not kept, choose it again after freeing space |
| Storage full while saving the draft of a new file | "Not saved" with "The previous save is still on this device", though there is none | The app gives up the reserve and tries the save once more. If that fails, the file was not saved, nothing is half saved, choose it again after freeing space |
| Storage full while opening, also after a reload | The page waits 40 seconds, then "Another tab changed the draft. Reopen it to see the current version." | The last save opens for reading only. Free space, then retry |
| The record names a draft, the database is empty | A general storage message with Retry and "Prepare online". Neither helps | The browser cleared this draft. The server has no copy of work that was not shared. Acknowledge, then choose a file. Where the draft was shared, a link to the shared import |
| The record names a file that was never read, and the file is gone | For an editor the record is cleared and nothing is said. For a viewer it stays | The file was cleared before it was read. Choose it again |
| The draft is there, the file is gone | A general storage message, and the draft stays locked | The draft opens, because its rows are in the database |
| The database holds a draft, the record names none | A general storage message | The record is repaired from the draft |
| Everything is gone, the record too | "This browser is not prepared." | The same. Nothing is left to tell the difference, so the warning comes before a file is chosen |
| An accepted file that the reader then refuses, at once or after a restart | A general storage message, and the workspace stays locked | The reader's own reason, the file let go, choose another |

## What is measured

The recorded readings are of the 25-row sample only: [2026-12-23](../offline-import-draft/history/2026-12-23-recovery.md) and [2026-12-24](../offline-import-draft/history/2026-12-24-main.md). The renderer held about 1.0 GB at Review, and the origin grew by 1.3 to 2.0 MB. Nothing is known for a large file.

| Reading | Files |
| --- | --- |
| Time and peak memory of reading, staging, first review, reopening and one saved edit | The 25-row sample, 3,000 rows (about 0.2 MB of CSV) and a CSV just under 10 MiB with 3,000 long rows, because more rows are refused. Workbooks of 3,000 rows and just under 3 MiB |
| Bytes stored on the device after staging and after ten edits | The same |
| Time for the save to pass between tabs and commit, against the 30 seconds after which a tab gives up | The same |
| Time to open after an upgrade from the version before | The largest CSV |
| The same readings with a copied inventory of 1,000 and 20,000 items | The 25-row sample and 3,000 rows |

Each reading names the browser and its version, the machine, the commit and the command. The offline page has the limits of the online import and none of its own.

[An import takes 3,000 rows at most](../../decisions/2026-12-31-an-import-takes-3000-rows.md) since 2026-12-31. The limit was 50,000 rows before, and the readings taken until then go up to that. A CSV of 3,000 rows can still come just under 10 MiB: `offline-measure file --rows 3000 --full` makes one of 10,433,553 bytes, about 3,480 to a row, and one cell may hold 32,767 characters.

## Step 0: The packet

This SPEC and PLAN, the goal's link in the [brief's map](../../explorations/local-first-import/BRIEF.md) and the `next` line of the [exploration](../../explorations/local-first-import/README.md). Markdown only.

## Step 1: The local reader

**Waits on:** nothing.

**Exists.** One worker, [Reader.main.ts](../../packages/catalog/web/src/Reading/Reader.main.ts), reads both formats. It applies the [size limits](../../packages/catalog/domain/src/Reading/Spreadsheet.rules.ts) and then the [staging limits](../../packages/catalog/domain/src/Staging/Staging.rules.ts): 3,000 rows (50,000 when this step was built), 200 columns and the length of headings and cells. It takes a file and a sheet, names every sheet of a workbook, and without a sheet reads the one with the most data. [`readLocalCsv`](https://github.com/beep-effect/inventory-import/blob/487a579a8508b8bfd805673c2ed0ba4c152a7b9b/packages/catalog/web/src/Reading/LocalCsv.rules.ts) is the offline entry. It asks for no sheet and refuses any name but `.csv`, and any workbook.

**New.** Schema first: a value for a file read on the device, which holds the upload's start, its pieces, and for a workbook the sheets and the one that was read. Then `readLocalFile`, which takes the file, an optional sheet, a key and the progress callback. It keeps every check of today: pieces in order, their sizes, and a finished read.

**Files.** `values/LocalFile.value.ts` (*new*) and `LocalFile.rules.ts` (*new*) in `packages/catalog/web/src/Reading/`, and `LocalFile.test.ts` (*new*) beside [LocalCsv.test.ts](https://github.com/beep-effect/inventory-import/blob/487a579a8508b8bfd805673c2ed0ba4c152a7b9b/packages/catalog/web/test/Reading/LocalCsv.test.ts).

**Proof.** For every case of `csvCorpus.ts` and `xlsxCorpus.ts` in [the web package's tests](../../packages/catalog/web/test/xlsxCorpus.ts), `readLocalFile` gives the table, the notes or the refusal that `readSpreadsheet` followed by the staging checks gives. `readSpreadsheet` alone does not hold the staging limits. A workbook with two sheets gives both names and reads the one asked for. A file over each limit is refused with its reason.

**Traps.**

- The reader looks at the bytes, not the name. A workbook named `.csv` is read as a workbook with a note. Do not add a check of the name.
- The reader loads the CSV and the workbook code as separate files. Both must be in the prepared shell, or a workbook fails offline only. The build in `vite.config.ts` requires the CSV one by name and not the workbook one. Step 5 adds it there, and step 9 proves it with the network off.
- The words "The file reader could not load. Reconnect and prepare offline access again." are for a missing file of the shell. Keep them apart from a damaged workbook.
- Leave `readLocalCsv` until step 5 has moved the page over. The page belongs to another lane now.

## Step 2: The driver

**Waits on:** nothing.

**Exists.** [Database.service.ts](../../packages/drivers/pglite/src/Database.service.ts) runs the migrations, then checks that exactly the known versions are applied. Its failure says `Open`, `Upgrade` or `Transaction`. A file that does not open is `Open`. A rejected migration and a newer database are both `Upgrade`.

**New.** Schema first: the failure also says `Newer`, when the database holds versions this build does not know, and nothing else changes. The versions are read before the migrator runs. The `memory://` database stays the in-memory twin.

**Files.** `packages/drivers/pglite/src/Database.service.ts`, [Database.test.ts](../../packages/drivers/pglite/test/Database.test.ts) and the README.

**Proof.** A test for each cause: a newer database, a failed statement, a connection that fails. After each, the data and the list of versions are what they were. A database whose versions have a hole is `Upgrade`, not `Newer`.

**Traps.**

- On a new database the table of versions does not exist yet. Its absence is not a failure.
- The [worker](../../packages/catalog/local/src/Database.main.ts) turns every failure into one word, `Unavailable`. This step does not change that. Step 4 does.
- Do not promise a "full" cause here. Whether PGlite tells a full disk apart from another write failure has not been tried. Step 3 finds out.

## Step 3: The first readings

**Waits on:** nothing.

**New.** A command, proposed as `bun run beep app offline-measure`, that makes synthetic files of a given row count, runs them in Chromium with a fresh profile and prints one record as JSON. Its schema comes first: file size and rows, times, peak memory, stored bytes, browser, machine and commit. Workbooks are written with [`Xlsx.stringify`](../../packages/foundation/modeling/xlsx/src/Xlsx.ts). No large file is committed.

The offline page refuses anything but the sample today, so the first readings use a page the command builds for itself. That page calls the reader's worker, the [database worker](../../packages/catalog/local/src/Workspace.browser.ts) and the [review](../../packages/catalog/domain/src/Review/Review.rules.ts) as they are. It covers the CSV rows of [the table](#what-is-measured) without tabs, upgrade or copied inventory. The workbook rows cover reading and review only, because a workbook cannot be saved before step 4. Step 7 fills in the rest through the real page.

It also answers one question for step 4: with the origin's quota lowered, what does a failed write look like, and does deleting the copied inventory free enough room for a save?

**Files.** `apps/inventory/cli/src/commands/OfflineMeasure/` (*new*), [Root.command.ts](../../apps/inventory/cli/src/Root.command.ts), [docs/commands.md](../../docs/commands.md) by its generator, and `history/` of this goal.

**Proof.** Three runs of each size on one commit, recorded in `history/` with the command. A second run of the command gives a record of the same shape.

**Traps.**

- The offline journey measures memory from the Linux process list, so a reading holds for Linux only. Say so in the record.
- A `memory://` database has other costs than IndexedDB. Measure the stored one.
- The database worker waits for an answer from the page before it reads or writes. The measuring page must answer it.
- `/tmp` is memory on the workstation. Put the browser's profile on disk, or the stored bytes count as memory.
- Run it alone. Check the machine's load first, and note it in the record.

## Step 4: Saved work

**Waits on:** steps 1, 2 and 3, and sharing step 5.

**Schemas.**

- [`Source`](../../packages/catalog/local/src/Draft.schema.ts) accepts what the reader gives: a CSV without a sheet, or a workbook with the sheet that was read. The check on the name's ending goes. Every other check stays.
- The worker says why it could not open: newer, not upgraded, not opened or a draft that cannot be read. It says why a request failed: full, or refused.
- A browser migration, the next number after sharing step 5's, that allows a second value in the draft's `reader` column for a workbook.

**Contract.** The worker's requests keep their shape. Their failed replies carry the reason. No store operation releases the copied inventory. The driver gains what the rescue needs: discard the engine without copying, open it again, open it for reading only, and keep the reason of a failure, full or refused. The twin is the owner over a `memory://` database, as the [present tests](../../packages/catalog/local/test/Owner.test.ts) use it.

**Implementation.** Preparing a browser makes [a reserve of 8 MB](../../decisions/2026-12-30-a-reserve-is-given-up-first-when-the-disk-is-full.md), beside the database and never inside it. When a save is refused for space, the worker does this:

1. Pause the [feed's reader](../../packages/catalog/local/src/internal/inventoryFeed.ts).
2. Discard the engine so that it copies nothing more.
3. Delete the reserve.
4. Open the last saved state, which takes about 1 second.
5. Try the save once more, and only then answer.

The reserve is made again later, not straight after the save. PGlite exports `IdbFs`, so the driver can extend it. After a failed copy it copies nothing more and keeps the browser's `QuotaExceededError`. [The readings](history/2026-12-30-full-disk.md) used a stand-in that does this.

**Files.** In `packages/catalog/local/`: `Draft.schema.ts`, `Database.main.ts`, `Workspace.browser.ts`, `internal/migrations.ts`, `internal/privateDraft.ts`, `internal/draftStore.ts`, `internal/owner.ts`, `internal/inventoryFeed.ts`, a module for the reserve in `internal/` (*new*), their tests and the README. `internal/inventoryReplica.ts` changes only to pass on the reason of a failed query, which it drops today. In `packages/drivers/pglite/`: `src/Database.service.ts`, `test/Database.test.ts` and the README.

**Proof.** A database from each earlier version opens with its draft, choices, Undo and Redo. A database from this version refuses to open with the migrations of the one before, and is unchanged. A workbook draft goes through save, edit, Undo and reopen. A stored draft with a damaged piece answers that it cannot be read, and its rows stay. In a real browser, with the limit lowered as `offline-measure space` does: refuse a save, rescue it, retry and restart, and find exactly one stored edit. The same with a live feed. With the disk full and no reserve left, the last save can be read, also after a reload.

**Traps.**

- Without a migration, an earlier build would open a workbook draft, fail its check on the name and call the draft damaged. With one, it says that the work is from a newer version. That is why the `reader` column changes.
- `Upgrade.test.ts` counts the versions and changes with the migration. [BrowserUpgrade.ts](../../packages/catalog/local/test/BrowserUpgrade.ts) appends to the list and does not.
- Never close the engine in the ordinary way after a refusal. Closing copies its files, and the refused edit comes back as saved. The driver's scope closes it that way today.
- Never answer "not saved" before the rescue has ended.
- Keep the Web Lock from the discard to the second try. The driver takes it in the same scope as the engine, so closing that scope lets another tab's worker in.
- The first save of 50,000 rows, the limit at the time, and its second try together come close to the 30 seconds after which the page gives up. The page waits for the commit with progress, which step 5 builds.
- Do not make the reserve again in the same breath. The next edit was refused in 2 of 3 runs.
- Do not trust the browser's estimate. It reported 10.7 GB free while the save was refused.
- A `BEGIN` that fails while copying has begun in memory, and Effect's client sends no `ROLLBACK`.
- A tab that closes between deleting the reserve and the save must open at the last save.
- The browser compresses what it stores. Fill the reserve with bytes that do not compress, and check the size stored.
- Sign-out and turning offline access off delete [one database by its name](../../apps/inventory/src/web/Offline/Cleanup.browser.ts). The reserve must go with it. Step 5 owns that file and adds the call.
- Never delete the draft, its choices or its delivery records to make room.
- The owner answers one request at a time, and each reply carries the whole draft to every tab. Look at the readings of step 3 before adding anything to a reply.

## Step 5: The page

**Waits on:** step 4, sharing step 8 and pull request 2553.

**Exists.** [Files.browser.ts](../../apps/inventory/src/web/Offline/Files.browser.ts) writes the record first, then the Blob, then the draft. A restart in between resumes. [Offline.runtime.ts](../../apps/inventory/src/web/Offline/Offline.runtime.ts) shows a workspace or a lock with one reason.

**New.**

- The sample's check goes, and the page reads any file through `readLocalFile`. A refused file gives the reader's reason and lets go of the record and the Blob, also after a restart.
- Where a workbook has two or more sheets with rows, the app [asks which one to read](../../decisions/2026-12-29-an-offline-workbook-asks-which-sheet-to-read-first.md) before it saves a draft. Only the file is kept until the answer, so a restart asks again. The suggestion is the sheet the reader would choose by itself. A workbook with one such sheet is read without asking.
- Rules first: one pure function from the record, the Blob, the database's answer and the draft to one line of [the recovery table](#what-is-found-and-what-the-person-is-told). The page does what the function says.
- A lost draft is a state of its own. It ends when the person acknowledges it, and only then is the record cleared.
- The comparison keys are computed once for each draft and revision.

**Files.** `Recovery.rules.ts` (*new*) and its test, `Files.browser.ts`, `Cleanup.browser.ts` (deletes the reserve too), `Offline.runtime.ts`, [Owner.browser.ts](../../apps/inventory/src/web/Offline/Owner.browser.ts), [OfflineRefusal.value.ts](../../apps/inventory/src/web/Offline/values/OfflineRefusal.value.ts), `Prepared.value.ts`, [OfflineComparison.rules.ts](../../packages/catalog/web/src/Review/OfflineComparison.rules.ts), `LocalCsv.rules.ts` and its test (deleted), the sample's digests and the required workbook reader in [vite.config.ts](../../apps/inventory/vite.config.ts), and the refused file in `OfflineImportDraft.command.ts`.

**Proof.** A test for each line of the recovery table. A test that a file refused after a restart frees the workspace. A test that counts reviews over three rounds with one revision and finds one, and one more after an edit.

**Traps.**

- At `c91d44f296`, before pull request 2553, [`comparedKeys`](../../packages/catalog/web/src/Review/OfflineComparison.rules.ts) runs the whole review to read the SKUs, once when a round starts and once when it ends. A round starts every ten seconds while the review is visible. It also runs when a round is already under way, and each time the page shows a draft. That pull request was open when this was written, and its branch keeps the keys of a draft and revision. Read the code again after it is merged. If a revision is still reviewed more than once, this step mends it. If not, this step adds only the test that counts, where it is missing.
- A reader that fails does not prove that no draft was saved. Another tab may have saved it. Ask the database again before letting go of the file.
- The record can be ahead of the database only when the database lost something. It must never be moved backwards to make the two agree.
- A tab that still runs an earlier build may write the record back without the fields it does not know, such as sharing's pause. Test it with an old and a new record schema before adding a field.
- An empty database after an eviction opens as a new one, with every migration applied. That is how a loss looks. Compare it with the record.
- A shared draft that was cleared is not lost. Sharing step 6's fields in the record say whether it was shared, if they hold the import's ID. If they do not, add it there and not in the database, which is what was cleared.
- The 30 seconds after which a tab gives up apply to the first save of a large file too. When the reading is near them, wait for the commit with progress. Do not raise the number blindly.
- `offline-import-draft` waits for "This rehearsal only accepts the clean sample." Change that check to a damaged file in the same pull request, and run the journey.

## Step 6: Screens

**Waits on:** step 5.

**Change.**

- The file choice says CSV or XLSX and the limits, in the words of the online one. "This rehearsal", "synthetic" and the sample's instructions go.
- A workbook with several sheets that have rows [asks first](../../decisions/2026-12-29-an-offline-workbook-asks-which-sheet-to-read-first.md): the sheets with their row counts, the app's suggestion marked, and one press to read one. The [sheet chooser](../../packages/catalog/web/src/Upload/SheetChooser.component.tsx) of the online import takes plain values already, but its words are for a sheet that was read. `SheetButton` does not fit: it starts a new upload.
- A screen or a line for each state of the recovery table, with its one action. The lost draft names the file.
- The prepare screen and the file choice say that the browser can clear work that was not shared, and to keep the original file. The prepare screen says it today. The file choice does not.

**Files.** [OfflineUpload.screen.tsx](../../packages/catalog/web/src/Upload/OfflineUpload.screen.tsx), [UploadPicker.component.tsx](../../packages/catalog/web/src/Upload/UploadPicker.component.tsx), [WorkspacePage.component.tsx](../../apps/inventory/src/web/Offline/WorkspacePage.component.tsx), [LockedWorkspace.component.tsx](../../apps/inventory/src/web/Offline/LockedWorkspace.component.tsx), [PrepareAction.component.tsx](../../apps/inventory/src/web/Offline/PrepareAction.component.tsx), [Prepare.screen.tsx](../../apps/inventory/src/web/Offline/Prepare.screen.tsx), [LocalDraft.component.tsx](../../apps/inventory/src/web/Offline/LocalDraft.component.tsx), [OfflineReview.screen.tsx](../../packages/catalog/web/src/Review/OfflineReview.screen.tsx), their tests, and the words that the `offline-import-draft` journey waits for.

**Proof.** A component test for each state. Then on screen: a workbook with two sheets, a file over the limit, a lost draft and a newer database, with what was typed and what was read.

**Traps.**

- The journey waits for "Choose a synthetic CSV" and "This rehearsal never shares your work" in `OfflineImportDraft.command.ts`, `OfflineAccess.task.ts`, `OfflineCleanup.task.ts` and `OfflineScreens.task.ts`. Change them with the screens. Sharing step 7 may have changed some already.
- "Turn off offline access" clears this organization's file and unsent changes, and an open workspace is the only place that offers it. Do not put it beside a locked draft as if it were a repair. If a locked draft needs a way to be given up, that is a question for Benjamin.
- After a full save the unsaved edit is only on screen. Keep the editor mounted, as [`send`](../../apps/inventory/src/web/Offline/Offline.runtime.ts) does now.
- `csvOnly` on the picker is used by the offline screen. Remove it when nothing uses it.

## Step 7: The full readings

**Waits on:** step 6. The readings with a copied inventory need the services of feed step 5.

**Change.** The measuring command drives the real page and fills in every row of [the table](#what-is-measured), three runs a size, on one commit. The record goes to `history/`.

It ends in one of two ways. Either each file within the reader's limits can be read, saved, reviewed and reopened, and the largest reading is written into the [local package's README](../../packages/catalog/local/README.md). Or a size cannot, and Benjamin is asked, with the readings, what the operator is told. The step does not set a limit.

**Files.** `OfflineMeasure/`, `history/` and the README's line.

**Proof.** The table with no empty cell, or a cell that says what failed and how.

**Traps.**

- A slow result is first a reason to look for waste. The whole draft is sent to every tab after each save, and the review runs again on each render of the draft. Mend that before calling a size too large.
- One machine and one browser are not a promise for others. Write the reading, not a claim about devices.
- WebKit can be started by the Playwright version we use, where its system libraries are present. One run of the short path there is worth recording. It does not make Safari a tested browser.

## Step 8: The offer

**Waits on:** step 7.

**Now.** The ordinary build holds offline import, and the server's setting `OFFLINE_IMPORT` turns it on. The journeys and the measuring command run that build on the [local stack](../../packages/infra/src/internal/inventoryOffline.ts). [What step 8 built](history/2026-12-31-the-offer.md) describes it. The rest of this step is the plan as it was written.

**Existed before.** A build of its own for local trials, on `127.0.0.1`, started by the local stack with test accounts. The build, the address and the accounts were checked in these places:

| Side | Files, in `apps/inventory/` unless said otherwise |
| --- | --- |
| Build | `vite.config.ts` (the shell, the private worker's check) |
| Server | `src/server/WorkerApp.layer.ts`, `App.layer.ts`, `Security.rules.ts` and `env.d.ts` (the setting `OFFLINE_IMPORT_PREVIEW`, now `OFFLINE_IMPORT`) |
| Grant | [offlineAccess.ts](../../packages/access/host/src/internal/offlineAccess.ts) in the access host: a local address, test accounts switched on, and only the seeded accounts |
| Offline page | `src/web/Offline/Offline.main.tsx`, `Permission.browser.ts`, `Shell.browser.ts`, `Shell.main.ts` (the address only) |
| App | `src/web/Shell/App.component.tsx`, `Shell.atoms.ts`, `SignOutProgress.browser.ts` |

The prepare page is at `/prepare-offline-import`. No menu leads there.

**Change.**

- The ordinary build gets [an offline entry at Import](../../decisions/2026-12-29-offline-import-is-offered-in-the-normal-app-off-by-default.md), behind a server setting that is off by default. With the setting off, nobody sees the entry.
- The offer is made [in Chromium browsers only](../../decisions/2026-12-29-offline-import-is-offered-in-chromium-browsers-only.md). Any other browser is told that the online import works, and stores nothing.
- The operator still opts in, and the prepare screen says what stays on the device.

**Proof.** Seen on screen with the setting on: the way from Import to the prepare page, the preparation, and the online import in a browser that did not opt in. That browser has no private database, no shell and no record afterwards. With the setting off, or not set, Import shows no entry. A test of the browser check, and the words for another browser seen on screen.

**Traps.**

- Sign-out cleanup is behind the same check of the build. An offer without it would leave private data after sign-out. Change both together.
- Changing the build alone refuses every ordinary account, because the grant is for seeded accounts only. The offer to a signed-in operator needs the grant to read the real session and membership.
- A demo or impersonated session must still be refused.
- Today any browser that passes the preparation check would do. That check does not say whether the browser is Chromium, so the offer needs one that does, before anything is stored.
- Only the database worker may compile WebAssembly. The offline build writes that policy for the worker's file in `vite.config.ts`. The ordinary build needs the same line.
- The ordinary build refuses to emit any offline file, by a check in `vite.config.ts`. The offer replaces the check. It does not only delete it, because the first screen must stay free of them.
- The first screen must not download the database engine or the shell. Look at the build's bundle report before and after.
- No deployment. The offer in the ordinary build is still a local one.

## Step 9: The journey and the close

**Waits on:** step 8.

**Exists.** [`offline-import-draft`](../../apps/inventory/cli/src/commands/Journey/OfflineImportDraft.command.ts) covers a missing shell file, a refused file, two tabs, an interrupted write, a one-byte quota on an edit, a rejected, a corrected and a stale migration, an interrupted read, the clock, expiry, a viewer, removal and cleanup. The feed and sharing goals each add one journey.

**New.** `bun run beep app journey offline-import-readiness`: a real CSV and workbooks made by the journey, the sheet question, refused files and a restart, a full disk at the first save and at an edit with a copied inventory, each rescued by the reserve, a second refusal with no reserve left, a reload while the disk is full, storage cleared under a draft, a newer database under an older build, a tab closed and an owner changed during a large first save, and the offer.

It runs in Chromium, which is the browser this repository's journeys drive. Quota and process memory are read through Chromium's own tools, so those drills cannot run elsewhere.

**Files.** `OfflineImportReadiness.command.ts` (*new*) and task files beside it in `apps/inventory/cli/src/commands/Journey/`, the journey list, `localOnlyJourneys` in [CiPartitions.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/CiPartitions.check.ts), [docs/commands.md](../../docs/commands.md) by its generator, `history/`, and the pages that describe the offline journeys.

**Proof.** The full local acceptance is these commands on one commit: `bun run beep app journey import-sample`, `offline-import-draft`, `inventory-comparison-feed`, `offline-import-sharing` and `offline-import-readiness`. Then 20 recorded runs of the storage, upgrade and ownership drills, which may run back to back. The closing pull request holds Markdown only, and `bun run beep goals done offline-import-readiness` prints `goals/offline-import-readiness: complete`.

**Traps.**

- Clearing storage through the browser's tools clears what it is told to. A real eviction takes what the browser chooses. Drill three cases: the database alone, the file alone, and everything.
- The [upgrade task](../../apps/inventory/cli/src/commands/Journey/OfflineUpgrade.task.ts) changes only the migrations. It makes a private copy of the ordinary build whose database package also holds an older, a newer and a failing version, and the worker's name picks one. Its page and schemas are always the current ones. To show an older app under newer data, this journey needs a second build with one migration less. That is new work.
- A run that fails for a reason of the machine is recorded too, and the count starts again.

## What the design leaves unproved

- The rescue on a disk that is really full, or in another browser. The readings lowered Chromium's limit.
- The rescue inside the driver and the owner, with a second tab. The readings called its steps from outside, one after another.
- The rescue of a draft near 10 MiB.
- Whether a 10 MiB CSV can be held and reviewed in the page. Steps 3 and 7 have to show it.
- Which stores a browser clears together under pressure. The table covers each store alone and all of them. A mix of two is treated by the same rules and is not drilled.
- Firefox, Safari, phones and machines with little memory.
