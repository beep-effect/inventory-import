---
type: Plan
title: Offline import sharing plan
description: Nine steps from schemas to a repeated local journey, each with its files, its proof, what it waits on and the traps found in the code.
---

# Offline import sharing plan

The [specification](SPEC.md) says what must be true at the end. This page is enough to start any step from a fresh clone. Its facts were read in the code on 2026-12-29 at `5bd6cc8e15`. File names marked *new* are proposals. "Feed step" means a step of [the feed goal's plan](../inventory-comparison-feed/PLAN.md).

## Steps

| # | Work | Proof | Status |
| --- | --- | --- | --- |
| 0 | [Write this packet](#step-0-the-packet) | `bun run beep docs check` passes and `bun run beep docs links explorations/local-first-import` lists the goal | done |
| 1 | [Schemas](#step-1-schemas) | Round-trip property tests | done |
| 2 | [Service contracts, twins and delivery rules](#step-2-contracts-and-rules) | A delivery program runs on the twins with each reply lost | done [notes](history/2026-12-29-delivery-rules.md) |
| 3 | [Keep the upload key's binding in D1](#step-3-the-upload-binding) | Slow tests on a migrated database | done [notes](history/2026-12-29-upload-binding.md) |
| 4 | [Cancel an uncertain choice in the model](#step-4-cancellation) | Domain proofs, stories and mutants, both orders of arrival | done [notes](history/2026-12-29-withdrawal.md) |
| 5 | [The delivery record and sender in the worker](#step-5-the-worker) | Worker tests against a fake server | done [notes](history/2026-12-29-delivery-worker.md) |
| 6 | [Access, pause and the setting](#step-6-access) | Route and access tests | done [notes](history/2026-12-30-access.md) |
| 7 | [Screens and the handover to Review](#step-7-screens) | Component tests, then seen on screen | done [notes](history/2026-12-30-screens.md) |
| 8 | [The journey and the close](#step-8-the-journey-and-the-close) | 20 runs back to back and `bun run beep goals done offline-import-sharing` | done [notes](history/2026-12-30-journey.md) |

## Order

Steps 1 and 2 run one after another. Steps 3, 4 and 5 can then run at the same time, because step 5 is built against a fake server. Step 6 needs 5, step 7 needs 4 and 6, and step 8 needs 3 and 7. No step waits for a date.

Steps 1 to 5 can start before the feed goal is finished. The parts they build on, feed steps 3 and 6, are in `main`. Step 6 waits for feed steps 5 and 7, step 7 for feed step 7 and step 8 for feed step 8, because they change the same files.

Current blocker: none.

### Who changes which files

A file has one owner here. The others leave it alone, or change it as the last column says.

| Files | Owner | The others |
| --- | --- | --- |
| `packages/catalog/domain/src/Delivery/` (*new*) and `packages/catalog/web/src/Draft/` | Step 2 | A contract that cannot be met as written goes to the orchestrator first and lands as its own pull request. Step 4 adds only the words and the outcome of its refusal to `packages/catalog/web/src/Draft/` |
| `apps/inventory/migrations/`, `CatalogDeparture.adapter.ts`, `Imports.handler.ts`, `ImportStore.port.ts`, `Catalog.memory.ts`, `packages/catalog/domain/src/Upload/`, `Models.service.ts`, `Upload.atoms.ts` and the upload tables | Step 3 | Never |
| `Catalog.model.ts`, `CatalogMember.api.ts`, `packages/catalog/domain/src/Import/` except the handler and the store port, `packages/catalog/domain/src/Review/`, the mutants, the lock and `verification.json` | Step 4 | Never |
| `packages/catalog/local/` and `tables.md` | Step 5 | Step 2 adds the delivery service and its twin to `packages/catalog/local/` before step 5 starts. Step 3 changes `tables.md` only if a D1 rule there names tables |
| `offlineAccess.ts`, `App.layer.ts`, `WorkerApp.layer.ts`, `env.d.ts`, `inventoryOffline.ts` | Feed step 5 until it is merged, then step 6 | Step 3 needs one line in `App.layer.ts` for its adapter, and merges `main` first |
| `apps/inventory/src/web/Offline/` | Feed step 7 until it is merged, then step 6 for the `.ts` files and step 7 for the `.tsx` files | Step 7 changes `Offline.runtime.ts` only after step 6 is merged |
| Files in `Journey/` and `CiPartitions.check.ts` | Feed step 8 until it is merged, then step 8 | Never |
| `Boundaries.check.ts` and `Boundaries.test.ts` | Feed step 4 | No step here should need a new entry. See the first trap of step 5 |
| `FallowGroups.data.ts`, `fleet-fallow.yml` and `PrePushWorkflows.data.ts` | None | Every new source file in `packages/catalog/domain/` needs a group there. Steps 2 and 4 add their own. Whichever merges second merges `main` first |

## What drifted since the exploration

- The key of an upload is still lost when it finishes, is discarded or expires, because its [D1 row](../../packages/catalog/host/src/ImportUpload.table.ts) is deleted. The [upload aggregate](../../packages/catalog/domain/src/Upload/Upload.state.ts) now keeps how each upload ended, by upload ID. What is missing is the way from key to ID.
- The [page member header](../../packages/access/contract/src/Access.contract.ts) already makes the server refuse a request made for another member. The research asked for this check.
- [Recheck](../../packages/access/host/src/internal/offlineAccess.ts) already separates a confirmed removal from an uncertain answer, and [cleanup](../../apps/inventory/src/web/Offline/Cleanup.browser.ts) already clears one membership. Nothing is sent on the strength of a recheck yet.
- Confirm has an outcome lookup, the `press` endpoint of [the imports API](../../packages/catalog/contract/src/Catalog.contract.ts). Review choices have none, and nothing can cancel one.
- The hosted model keeps the receipt of an accepted command [for ever](../../apps/model/src/Retention.data.ts). A refused command leaves none, so a late copy of it is decided again and may then be accepted.
- `packages/catalog/local` now holds the feed's copy and makes network requests from the worker. Its [boundary rule](../../packages/tooling/tool/cli/src/commands/Laws/Boundaries.check.ts) keeps the online queue's code, which is in the catalog web package, out of the worker.
- Every hosted part is out of scope since 2026-12-29.

## Step 0: The packet

This SPEC and PLAN, the goal's link in the [brief's map](../../explorations/local-first-import/BRIEF.md#map) and the `next` line of the [exploration](../../explorations/local-first-import/README.md). Markdown only.

## Step 1: Schemas

**Waits on:** nothing. A branch can name `goals/offline-import-sharing#1` once this packet is in `main`.

**Change.** Add the values below.

| Schema | Holds |
| --- | --- |
| Upload attempt | Organization, member, upload key, upload ID and the digest of the upload's start |
| Attempt answer | The upload ID with how it stands: Bound (its upload never began), Uploading, Finished, Discarded or Expired. A key reused with another start is a refusal |
| Delivery of a choice | Unsent, Sent (command frozen, outcome unknown), Cancelling, Accepted, Cancelled or Refused with the reason |
| Sharing | Private, Uploading, Shared (import ID) or Refused, with the pause beside it |
| Shared draft | The local draft's ID, its sharing state, and each choice with its delivery |

**Files.** `packages/catalog/domain/src/Delivery/values/` (*new*) and tests in `packages/catalog/domain/test/`. A withdrawal's answer (withdrawn, or not yet known) is a value of this goal too, so step 2 does not wait for the command of step 4. The attempt answer goes beside [Upload.payload.ts](../../packages/catalog/contract/src/Staging/Upload.payload.ts) in the contract package, because the HTTP contract names it.

**Proof.** Property tests: each schema round-trips. The digest is equal for equal starts and differs when the file name, a heading, the row count or the piece count differs.

**Traps.**

- The local file has its own ID. [`Source`](../../packages/catalog/local/src/Draft.schema.ts) refuses a file whose ID equals its upload key. Keep local ID, upload key and import ID as three values.
- The upload key is already made and saved with the file, in `Source.start.key`. Use it for the first attempt.
- The start holds the head and the counts, not the rows. The digest cannot show that a piece changed. The saved file never changes, so the sender must read every retry from it.

## Step 2: Contracts and rules

**Waits on:** step 1.

**Change.**

- **Upload attempts**, a `Context.Service` with an in-memory twin: bind a key to an upload ID or answer the binding it has, and forget an organization.
- **Draft delivery**, a `Context.Service` inside `packages/catalog/local/` with the calls the worker makes: begin, put a piece, finish, read the review, send a choice, cancel a choice. Its twin can lose, delay and repeat a reply.
- **Delivery rules**, pure functions: which action is next, what an answer does to the record, what Undo does in each state, when Confirm is blocked, and how one local choice becomes `MatchColumn` or `DecideRow` from a fresh read.

One program over the delivery service delivers a draft. It lives beside that service. Steps 3 to 5 supply adapters and no new rule.

**Files.** `packages/catalog/domain/src/Delivery/` (*new*) for the rules, the upload attempts and their twin. `packages/catalog/local/src/internal/` for the delivery service, its twin and the program (*new*). Tests in both packages, the files below in `packages/catalog/web/src/Draft/`, and the Fallow group files. Read [ReviewPressAct.rules.ts](../../packages/catalog/web/src/Draft/ReviewPressAct.rules.ts), [RetryQueuedReviewAct.rules.ts](../../packages/catalog/web/src/Draft/RetryQueuedReviewAct.rules.ts) and [ReviewActOutcome.rules.ts](../../packages/catalog/web/src/Draft/ReviewActOutcome.rules.ts) first. Move the parts both senders need into the domain package and let the web import them from there. Do not copy them.

**Proof.** Property tests on the twins, with replies lost, delayed and repeated in any order: one import, each choice recorded at most once, never out of order, and Confirm blocked while any choice is unresolved.

**Traps.**

- The laws let a `*.port.ts` or `*.memory.ts` file be imported only by a domain, a host or the app. The worker cannot load one, so its delivery service cannot be a port of the domain package. Rules and values can be shared.
- The three web files also import `@inventory/review`, `@inventory/kernel/Ids` and values of the web package. The worker may import none of these, so only the parts free of them can move.
- `DecideRow` carries the row's whole decision, not one cell. A second edit of a row builds on the first, and its `saw` is the change the first one recorded. Build a command only after the one before it has an outcome and a fresh [`ImportReview`](../../packages/catalog/domain/src/Draft/ImportReview.query.ts) was read with that receipt as `atLeast`.
- Freeze the command before the first send. Never rebuild a sent command from a newer read to get past a refusal.
- An edit was made on a displayed cell. If the fresh read shows another value there, the choice is held and shown. It is not sent over the new value.
- The existing outcomes stay as they are: after a colleague's Confirm a choice is named and dropped, and after a colleague's decision on the same row it is held.
- An accepted choice may have recorded nothing, because the row already read that way. There is then no step for the shared Undo to take back.

## Step 3: The upload binding

**Waits on:** step 2. It can run beside the feed goal.

**Exists.** [`beginUpload`](../../packages/catalog/domain/src/Import/Imports.handler.ts) finds a pending upload by member and key. A finish repeated by the same ID answers the existing import.

**New.** A table that keeps organization, member, key, upload ID and start digest after the pending rows are gone. Begin binds the key first, then begins the upload under the bound ID. A repeated begin answers the bound ID and how that upload ended. A different digest is refused.

**Files.** `packages/catalog/host/src/UploadAttempt.table.ts` and its adapter (*new*), one new folder in `apps/inventory/migrations/`, `Imports.handler.ts`, [ImportStore.port.ts](../../packages/catalog/domain/src/Import/ImportStore.port.ts), [importUploads.ts](../../packages/catalog/host/src/internal/importUploads.ts), [Catalog.contract.ts](../../packages/catalog/contract/src/Catalog.contract.ts), [importReads.ts](../../packages/catalog/host/src/internal/importReads.ts) if the pending lookup moves, [Catalog.memory.ts](../../packages/catalog/domain/src/Catalog.memory.ts), [UploadCommands.port.ts](../../packages/catalog/domain/src/Upload/UploadCommands.port.ts), [Models.service.ts](../../apps/inventory/src/server/Models.service.ts), [App.layer.ts](../../apps/inventory/src/server/App.layer.ts), [Upload.atoms.ts](../../packages/catalog/web/src/Upload/Upload.atoms.ts) if the answer's shape changes, [CatalogDeparture.adapter.ts](../../packages/catalog/host/src/CatalogDeparture.adapter.ts), [tables.md](../../docs/standards/tables.md) if a rule's list names tables, and the tests [Uploads.slow.test.ts](../../packages/catalog/host/test/Uploads.slow.test.ts), `CatalogTables.test.ts`, `CatalogTables.slow.test.ts`, `CatalogDeparture.slow.test.ts` and [ExpiredUploads.slow.test.ts](../../apps/inventory/test/server/ExpiredUploads.slow.test.ts).

**Proof.** On a migrated database: a second begin during the upload, after finish, after discard and after expiry each answer the first upload ID. Two begins at once bind one ID. A bound key whose upload never began starts under that ID. Another start under the same key is refused. The same key from another member or organization is its own attempt. An organization that left has no rows in the table.

**Traps.**

- An unfinished upload expires [one hour](../../packages/catalog/domain/src/Staging/Upload.rules.ts) after it began. The person may be offline longer. After a definite Expired or Discarded, the sender may start one new attempt with a new key for the same local file, and saves that key before it sends. After any other answer it keeps the old key.
- `Models.service.ts` treats an upload that was already begun as success, and `begun` returns nothing. Begin must read how the upload stands and must not rely on that call.
- A crash between binding the key and beginning the upload leaves a bound key without an upload. The next begin starts it under the bound ID.
- The pending row is inserted when it is absent. A late begin must check that the upload has not ended first, or it puts that row back.
- The online upload keeps its key only in memory. It keeps working, and it gains the same protection without a change to its screen.
- A removed import keeps its attempt row. A late begin must not bring it back.
- Never rewrite an applied migration. `drizzle-kit` generates the new one.

## Step 4: Cancellation

**Waits on:** step 2. It can run beside the feed goal.

**Exists.** The same command ID with the same input answers its first receipt. `DecideRow` carries a `step`, the press's own identity. Neither can stop a request that is still on its way.

**New.** A command that withdraws one step of an import, recorded on the `Import` aggregate. `MatchColumn` and `DecideRow` both read that aggregate and refuse a withdrawn step before any other check of their own. `MatchColumn` gets an optional `step`, because it has none.

An uncertain Undo then runs in this order:

1. Send the withdrawal under its own saved ID until it is answered.
2. Send the original again, with its same ID and payload.
3. A receipt means that the original was recorded before the withdrawal. The shared history takes it back with `UndoRowStep`, or a new match for a column.
4. With the withdrawal accepted, a refusal by the model's own rules means that it was not recorded and never will be. The choice is Cancelled, and local Redo makes a new choice with a new ID.
5. A lost answer, a session failure or a role failure settles nothing. The choice stays uncertain and both are sent again later.

Benjamin's rule is to settle the original command by its receipt before undoing it. The model has no call that reads a receipt, so sending the original again is that read. The withdrawal comes first so that the resend cannot record the choice the person just took back.

A refused choice gets the same withdrawal when the person undoes it. A refusal leaves no receipt, so a delayed copy could still be accepted after the reason for the refusal has gone. [Letting the draft go withdraws no refused choice](history/2026-12-29-withdrawal.md#what-step-5-has-to-know): the import was confirmed by then, and a choice made before a confirm is refused.

**Files.** `WithdrawAct.command.ts` and `ActWithdrawn.event.ts` (*new*) in the `Import` folder, [Import.state.ts](../../packages/catalog/domain/src/Import/Import.state.ts), `Import.transition.ts`, `Import.aggregate.ts`, `Import.rejection.ts`, the command and event unions, [MatchColumn.command.ts](../../packages/catalog/domain/src/Import/commands/MatchColumn.command.ts), [DecideRow.command.ts](../../packages/catalog/domain/src/Review/commands/DecideRow.command.ts), [Deciding.decision.ts](../../packages/catalog/domain/src/Review/Deciding.decision.ts), `Deciding.transition.ts`, [Catalog.model.ts](../../packages/catalog/domain/src/Catalog.model.ts), [CatalogMember.api.ts](../../packages/catalog/domain/src/CatalogMember.api.ts), `ReviewActOutcome.rules.ts` and [ReviewActFailure.rules.ts](../../packages/catalog/web/src/Draft/ReviewActFailure.rules.ts) for the new refusal, `packages/catalog/domain/mutants/mutants.json`, `test/Catalog.lock.json`, `test/verification.json`, the tests `Import.prove`, `Deciding.prove`, `MatchColumn.api` and `Review.story` in `packages/catalog/domain/test/`, and the Fallow group files.

**Proof.** Stories and proofs: withdraw before the choice, after it, and both at once. After an accepted withdrawal no event of that step is ever recorded. A viewer, another organization and a closed import are refused. Import states stored before this change still decode. Removing the check breaks a named rule and kills its mutant.

**Traps.**

- "At once" is safe only if the choice and the withdrawal are ordered on the same aggregate. `DecideRow` is decided across the import and the row. Show the race in a test on the real runtime, not only in the twin.
- The library answers a recorded command from its receipt before the model decides. The withdrawn check can therefore come first. Placed later, a withdrawn step could be answered "no change", which reads as accepted.
- The withdrawal takes no change number. Add it to the commands `EveryChangeHasItsOwnNumber` in `Import.transition.ts` exempts. A numbered one would make every open review stale for Confirm and would have to reach the stored rows and the import's status first.
- A rule in `Deciding.transition.ts` proves nothing until `Deciding.decision.ts` lists it.
- A member can withdraw only their own step. Save the member with the withdrawn step, and refuse a choice only when both match.
- The comment in `DecideRow.command.ts` says that asking one question twice pushes the prover past 4,096 paths. Ask the new question once.
- The web matches every refusal by name, so a new one stops the type check until it has an outcome and words.
- An import closed by a Confirm refuses the withdrawal. The resend then gives the outcome, and the choice cannot land on a closed import. A reopened import has a new `opening`, which refuses the old choice too.

## Step 5: The worker

**Waits on:** step 2. Feed step 6 is in `main`. It is built against a fake server.

**Exists.** The [draft store](../../packages/catalog/local/src/internal/draftStore.ts) saves the file and its choices in one transaction. Undo and Redo move a cursor. The [owner](../../packages/catalog/local/src/internal/owner.ts) handles one request at a time.

**New.**

- The fourth browser migration: the draft's sharing state and pause, its attempts, and the delivery of each choice with its frozen command and outcome, in tables of their own.
- A sender beside the feed's reader. It saves "sent" before each request, makes the request outside any transaction, and saves the answer in a second one.
- Commands to share, pause and resume. Undo follows the delivery state. A choice that was never sent is cancelled here, an uncertain or refused one goes to step 4's order, and an accepted one is left to the shared review.
- A reply that shows each choice's delivery, for the screens.
- A command that lets go of one shared draft. It deletes the file, the choices and the delivery records in one transaction, for that draft only, and leaves the copied inventory. It is refused while a choice is uncertain. Step 7 decides when to call it.

**Files.** In `packages/catalog/local/`: [migrations.ts](../../packages/catalog/local/src/internal/migrations.ts), `draftStore.ts`, `owner.ts`, [Draft.schema.ts](../../packages/catalog/local/src/Draft.schema.ts), [Database.main.ts](../../packages/catalog/local/src/Database.main.ts), [Workspace.browser.ts](../../packages/catalog/local/src/Workspace.browser.ts), new table and sender files, tests, [tables.md](../../docs/standards/tables.md) TB-3, which counts the browser's tables, and the [README](../../packages/catalog/local/README.md), which says today that the package has no upload or Confirm command.

**Proof.** Tests against a fake server: lose each reply, restart after each save, repeat and reorder answers, move ownership during begin and deliver the old owner's answer late. A database from the release before upgrades with its draft and choices. A worker started without sharing makes no draft request. Letting go twice, or with a restart in between, ends the same, and a second file can then be saved.

**Traps.**

- The boundary rule lets this package import the catalog's domain and contract packages and `effect`. It may not import the web package, the kernel or `@alchemy.run/domain`. If the model's client needs more, wrap it in the domain package. Do not widen the rule.
- A new edit deletes every cancelled press after the cursor. Were the delivery kept there, typing after an uncertain Undo would erase the ID and payload still needed to settle it.
- The owner answers one request at a time. An upload must not hold that queue, or typing waits for the network.
- A new owner starts from the saved state. Give each run of the sender a generation and drop an answer from an older one. A "sent" choice is uncertain after a transfer, never unsent.
- The three existing migrations are applied in real browsers. Append, never edit.
- An older tab can still talk to the worker. New replies need the version check the present ones have.
- A failed save stops the sender. Unsaved work is never sent and blocks Confirm.

## Step 6: Access

**Waits on:** step 5, and feed steps 5 and 7, which change the same files.

**Exists.** `Recheck` answers the current role or a confirmed removal. Coming back online [already asks for it](../../apps/inventory/src/web/Offline/Offline.runtime.ts). Removal already clears a membership. The prepared record already holds the [page's member](../../apps/inventory/src/web/Offline/values/Prepared.value.ts).

**New.**

- A setting of the server that says whether sharing is offered, given to the page the way feed step 5 offers the feed.
- Sending starts only after a recheck granted edit permission. Every request carries the page member header.
- A saved pause. It is set when a check finds a viewer, or a request is refused for the role. It ends only when the person chooses to resume after edit permission is back.
- What each answer does to the sender:

| Answer | Sender | Draft on the device |
| --- | --- | --- |
| Same member, may edit, not paused | Sends | Editable |
| Same member, viewer | Stops, pause saved | Read-only within the window |
| Same member, may edit again, paused | Waits for the person to resume | Read-only until then |
| Session expired, or no answer | Stops, keeps every ID | Kept, locked when the window ends |
| Another account or organization | Stops | Kept apart under its own membership |
| Membership removed | Stops for good | Cleared in all tabs |

**Files.** [Permission.browser.ts](../../apps/inventory/src/web/Offline/Permission.browser.ts), [Enrollment.browser.ts](../../apps/inventory/src/web/Offline/Enrollment.browser.ts), [Access.rules.ts](../../apps/inventory/src/web/Offline/Access.rules.ts), `Prepared.value.ts`, `Offline.runtime.ts`, [Owner.browser.ts](../../apps/inventory/src/web/Offline/Owner.browser.ts), [Files.browser.ts](../../apps/inventory/src/web/Offline/Files.browser.ts), which writes the `pending` count, `Cleanup.browser.ts`, `offlineAccess.ts` only if the setting is answered there, [App.layer.ts](../../apps/inventory/src/server/App.layer.ts), [WorkerApp.layer.ts](../../apps/inventory/src/server/WorkerApp.layer.ts), [env.d.ts](../../apps/inventory/src/server/env.d.ts), [inventoryOffline.ts](../../packages/infra/src/internal/inventoryOffline.ts), and the tests [Access.test.ts](../../apps/inventory/test/web/Offline/Access.test.ts) and [OfflineAccess.test.ts](../../packages/access/host/test/OfflineAccess.test.ts).

**Proof.** Tests for each line of the table, with a reload and a second tab for the pause. A route test shows that begin and a choice are refused when the session's member differs from the header. With the setting off, no draft request is made.

**Traps.**

- The session can change between the recheck and a request. The recheck alone does not protect that gap, the header does. Today the offline page sends the header only when it prepares, so add it to the recheck and to every request.
- A 403 from the recheck does not prove removal. Only the signed `Removed` answer clears data.
- Prepared records already in a browser have no pause. Decode a missing one as not paused.
- The record's `pending` count feeds the sign-out question, which [asks when something is not on the server](../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md). It must count unresolved choices, not all choices.
- Clearing must also delete the delivery records and stop a sender in another tab before it writes again.

## Step 7: Screens

**Waits on:** steps 4 and 6, and feed step 7.

**Change.**

- At the file choice, say that the draft will be shared, with whom and when. The text "This device only · Never shared" and the rehearsal line on the prepare screen stay only where sharing is not offered.
- Show the transfer, and for each choice whether it is waiting, uncertain, refused or shared. Show the pause with its reason and a button to resume.
- When the import exists, offer the ordinary online Review of it. That screen reads the current inventory, the five counts and the totals, and holds the only Confirm.
- Review on this device adds the unresolved choices to its count of waiting ones, so Confirm is blocked with the reason.
- If a colleague confirmed first, show the stored Result and name the local choices it does not include.
- Let go of the device's copy [once the import is confirmed and its stored Result was read on this device](../../decisions/2026-12-29-the-device-keeps-a-shared-draft-until-its-import-is-confirmed.md), whoever confirmed it. Settle the uncertain choices first, then list those the Result does not include, then call step 5's command. Until then the draft opens offline, and the file choice says that a second offline file waits for it.

**Files.** [OfflineUpload.screen.tsx](../../packages/catalog/web/src/Upload/OfflineUpload.screen.tsx), [OfflineMatch.screen.tsx](../../packages/catalog/web/src/Match/OfflineMatch.screen.tsx), [OfflineReview.screen.tsx](../../packages/catalog/web/src/Review/OfflineReview.screen.tsx), [LiveReview.atoms.ts](../../packages/catalog/web/src/Review/LiveReview.atoms.ts), [ReviewMatch.hook.ts](../../packages/catalog/web/src/Review/ReviewMatch.hook.ts), [ReviewBody.runtime.ts](../../packages/catalog/web/src/Review/ReviewBody.runtime.ts), [LocalDraft.component.tsx](../../apps/inventory/src/web/Offline/LocalDraft.component.tsx), [WorkspacePage.component.tsx](../../apps/inventory/src/web/Offline/WorkspacePage.component.tsx), [Prepare.screen.tsx](../../apps/inventory/src/web/Offline/Prepare.screen.tsx) and their tests.

**Proof.** Component tests for each delivery state, the pause, the blocked Confirm and the release of the copy after a Confirm here and after a colleague's. Then the readings of the specification, seen on screen with two members.

**Traps.**

- Do not put offline choices into the online queue. It lives in another browser store, so removal would miss it and there would be two senders.
- A colleague can see the draft as soon as the upload finishes, before the choices have arrived. A colleague can also confirm then. The device must show the choices that came too late. It must not hide them.
- The blocked Confirm holds on this device. It cannot hold a colleague's.
- [Confirm](../../packages/catalog/web/src/Review/ReviewConfirm.atoms.ts) already recovers a lost answer and is refused when the draft moved. Add nothing beside it.
- An answer that the import is confirmed is not enough to let go. The Result must have been read from the server and shown here with the list. If that read fails, or the tab closes before it, the copy stays.
- The decision covers a confirmed import only. Where the shared draft was discarded or expired on the server, keep the copy as today and ask the orchestrator before adding a rule.
- The local Undo button must not offer to undo an accepted choice. The shared review does that.

## Step 8: The journey and the close

**Waits on:** steps 3 and 7, and feed step 8.

**Change.** `bun run beep app journey offline-import-sharing`, built on the offline launcher with sharing offered. It runs the drills of the specification with two members of one organization and one of another. Record the runs in `history/`, then close the plan in a Markdown-only pull request.

**Files.** New files in `apps/inventory/cli/src/commands/Journey/`, its [Journey.command.ts](../../apps/inventory/cli/src/commands/Journey/Journey.command.ts), [OfflineBrowser.task.ts](../../apps/inventory/cli/src/commands/Journey/OfflineBrowser.task.ts), [OfflineApp.task.ts](../../apps/inventory/cli/src/commands/Journey/OfflineApp.task.ts), [Journey.test.ts](../../apps/inventory/cli/test/Journey.test.ts), [CiPartitions.check.ts](../../packages/tooling/tool/cli/src/commands/Laws/CiPartitions.check.ts), the generated `docs/commands.md`, this packet and its `history/`.

**Proof.** At least 20 runs back to back on one unchanged revision. `offline-import-draft`, `inventory-comparison-feed` and `import-sample` still pass. `bun run beep goals done offline-import-sharing` prints `goals/offline-import-sharing: complete`.

**Traps.**

- Losing a reply means that the server handled the request and the browser never got the answer. Dropping the request tests something else. Do both.
- The traffic monitor counts uploads and edits as unexpected. Allow them for this journey only.
- Count drafts and items from what is stored, not from the screen alone.
- A journey that CI does not run must be named in `localOnlyJourneys` with its reason.

## Closing note

All nine steps are done. [The 20 runs](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#the-20-runs) passed back to
back on `40a3792d8c`. [The journey's record](history/2026-12-30-journey.md) says which drill or test holds each line of the
specification and what was found on the way. The journey passed once more on `cee19f5972`, after the online Review began to hold
its Import button. No press met a held button in that run. Sharing is off by default and nothing is deployed.

[The known limits](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#known-limits-for-readiness-step-5) are gathered for
the readiness goal, whose step 5 changes the page next, beside
[what was not seen on screen](history/2026-12-30-twenty-runs-of-the-sharing-journey.md#not-seen-on-screen).

Two lessons for the next goals. Reviews found faults that no drill had: text typed into a cell was lost when the page opened
again by itself. And a drill that breaks a request has to say what it does with the next one, or it passes by chance.

## What the design leaves unproved

This list was written before step 1. The delivery now runs in the worker, and tests show both orders of a choice and its
withdrawal. [Heavier load](history/2026-12-29-withdrawal.md#the-race-on-durable-objects) was not measured. The last two lines are still true.

- That a choice and its withdrawal are ordered under load on the real runtime. Step 4 has to show it.
- Whether the model's client runs in the worker within the boundary rule. Step 5 has to show it.
- The size of the worker with that client, the time to send a 50,000-row file from it, and Firefox and Safari.
- How many withdrawn steps an import collects. Each is one uncertain Undo, so a few are expected. No limit is set.
