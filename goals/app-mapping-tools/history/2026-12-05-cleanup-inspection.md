---
type: History
title: Reading the cleanup journal
description: A CLI fixture proves that inspection returns outstanding intent and last confirmed versions and leaves a missing journal absent.
---

# Reading the cleanup journal

On December 5, `bun run beep map cleanup inspect --target <file>` read an external fixture journal. The fixture used the own-app target ID, two records and one pending create. Record A had two confirmed versions. Record B had a confirmed removal. The command printed one confirmed record (A, version 2) and one pending request with its stored name. Comparing the journal bytes before and after the command found them identical. A second invocation named a missing file; the process returned status 1 and the file stayed absent.

The [inspection command](../../../packages/tooling/tool/app-map/src/Cleanup.command.ts) and the guard share the interpretation of pending requests. [The projection test](../../../packages/tooling/tool/app-map/test/Cleanup.test.ts) also covers a lost edit alongside the earlier confirmed version. The [journal test](../../../packages/tooling/tool/app-map/test/RecordJournal.test.ts) checks the missing-file case.

## Reopening after a lost create reply

A loopback HTTP fixture accepted one POST, stored the generated name and recorded creation version 1. The client then reported a lost reply. The fixture advanced the record to version 2 before a new journal owner reopened the file. The owner passed one exact-name GET through the request policy. The server returned the record with its creation and current versions. The journal confirmed the original request with version 1. The server counted exactly one create and one lookup. The journal digest after recovery was `671e9da11a64a4291be8da201d55dd28e5d5e69e79f46d931ded8deca3e2a7d2`.

Recovery requires an exhaustive result for the original operation, one whole-name match, an unused ID and evidence of the creation version. An adapter with only the current version must leave the request pending. The [journal service](../../../packages/tooling/tool/app-map/src/RecordJournal.service.ts) holds the same write permit during reconciliation and atomically persists the receipt.

Step 8 remains open for wiring these operations to the guarded capture session and running conditional deletion on the own app. Its acceptance requires a run that keeps a record another writer edited.

## Inventory draft deletion

A disposable Inventory worker ran with a fresh migrated database in a loopback-only network namespace. An editor uploaded two model-backed, unconfirmed drafts. Another editor rematched columns on one draft. Its `press.seen` advanced from 0 to 1 while `revision` stayed at 0. Deleting it with the original `seen: 0` returned HTTP 409 (`DraftMoved`). A subsequent ID read found the edited draft. Sending the recorded version for the unchanged draft returned an empty HTTP 204. Its subsequent ID read returned HTTP 404 (`ImportNotFound`). A viewer's delete returned HTTP 403. These requests exercised the app's transport directly.

An upload-finish retry on the edited draft returned the current version. The open-drafts list returned the newest five, with `older: 1` when there were six drafts. A filtered URL returned the same window. Recovery must leave the create pending when only that window or a current version is available. The 46 raw response bodies from the loopback run have a local SHA-256 manifest with digest `fdeeb5f80df5b6910ef44e3984e4d38fa73bee5fc1334993ddb600551a480c8a`.

## Conditional cleanup through the journal

A second loopback trial ran the [cleanup task](../../../packages/tooling/tool/app-map/src/Cleanup.task.ts) against four records. It read all four through the guard. The record with a changed name and the record with a changed version received no DELETE. The unchanged record received a conditional DELETE and returned HTTP 204. For the fourth record, the server advanced the version immediately after returning its read snapshot. Its conditional DELETE returned HTTP 409 and the record survived. The journal recorded one confirmed removal and retained the conflicting intent. The local receipt digest was `a4eaeece9705f51c0fa213fa7fee4f54e0b5f445a3eb58943d78e8357f876749`. The guarded capture session and normal cleanup CLI still need a combined run on Inventory.

## Cleanup invoked from the CLI

In a two-draft loopback fixture, the first persistent Chrome context acquired a synthetic session cookie. The reopened context verified the cookie and started its cleanup listener under the target lease. A separate `bun run beep map cleanup --target <file>` process contacted that owner through its private journal directory. Both fixture creates and all three cleanup requests used the same rolling request budget. The server saw a read and a conditional delete for the unchanged draft, and one read for the separately edited draft. The CLI reported one removal, one version change and zero pending requests. The subsequent `cleanup inspect` showed only the edited record. The HTTP adapter gets its read fields, scope conditions and conditional delete body from the target file.

The same CLI also exercised a lost create reply. A partial search reported one omitted result. The journal kept the create pending and the owner sent no deletes. A later search returned a complete result, the complete generated name, the ID and an immutable creation version. The owner recovered the create and retained that record because its live version had advanced. Across both calls the server saw three initial creates, two searches and one delete. The receipt digests were `6b4cec35642f6c2aa7d1d7c8448092d331d11c374c5ff90c8cc1f895c4737b4e` for the two-draft run and `9ba983f45d82374be121e23cb1cd91980ad427df9b3feec2fa6b0194ba432c92` for the recovery run.

## Own-app cleanup command

A fresh migrated Inventory worker ran inside a network namespace with only loopback. The setup fixture persisted intent and staged two model-backed, unconfirmed drafts using their exact generated names. Upload finish supplied both original IDs and versions. A second editor rematched one draft. The fixture provided the original journal and synthetic local editor session to the browser owner. The owner closed and reopened Chrome, then verified a signed-in read of the open-drafts route before exposing cleanup.

A separate process ran `bun run beep map cleanup --target <own-app target>`. It removed the unchanged draft, reported the edited draft as version-changed and returned zero pending writes. Two independent reads, one using the guarded session and one using the app fixture, found HTTP 404 for the removed ID and HTTP 200 for the edited ID at `press.seen: 1`. The draft remained open and unconfirmed. `cleanup inspect` retained the original version 0 for the edited ID. The CLI receipt digest is `9a7f10893e180a4a6a4c3ece9897698c88966571844f89ac5656873a9a5d0844`. The independent read-back digest is `e5d2b744111d0e5391718554008be495f4c1796a78b08cc79c4211b8a6b5b161`.

Fixture setup sent upload and rematch requests directly to Inventory. The CLI's reads and deletion used the capture owner's guarded, paced browser transport. The initial browser launch encountered Chromium's Unix socket path limit before cleanup. The passing run used a short private temporary directory for Chromium sockets and a new database. Browser profiles and receipts stayed in the external evidence folder.

On another fresh worker with two unchanged listed drafts, the same CLI removed both. The two ID reads returned HTTP 404, the app's open-drafts window was empty with `older: 0`, and `cleanup inspect` returned zero confirmed records and zero pending requests. Its CLI receipt digest is `be5123bdfe047a9cc4a906e3f4db871855a591e96baa8e8731110f1b39c45d8a`. Both workers' namespaces were gone after exit, both target lock directories were empty and neither cleanup socket remained. The external evidence manifest covers 16 files across these two runs.
