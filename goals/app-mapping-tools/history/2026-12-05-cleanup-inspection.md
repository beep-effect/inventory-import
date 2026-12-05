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
