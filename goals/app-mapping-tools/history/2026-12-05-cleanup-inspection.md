---
type: History
title: Reading the cleanup journal
description: A CLI fixture proves that inspection returns outstanding intent and last confirmed versions and leaves a missing journal absent.
---

# Reading the cleanup journal

On December 5, `bun run beep map cleanup inspect --target <file>` read an external fixture journal. The fixture used the own-app target ID, two records and one pending create. Record A had two confirmed versions. Record B had a confirmed removal. The command printed one confirmed record (A, version 2) and one pending request with its whole generated name. Comparing the journal bytes before and after the command found them identical. A second invocation named a missing file; the process returned status 1 and the file stayed absent.

The [inspection command](../../../packages/tooling/tool/app-map/src/Cleanup.command.ts) and the guard share the interpretation of pending requests. [The projection test](../../../packages/tooling/tool/app-map/test/Cleanup.test.ts) also covers a lost edit alongside the earlier confirmed version. The [journal test](../../../packages/tooling/tool/app-map/test/RecordJournal.test.ts) checks the missing-file case.

Step 8 remains open for guarded live reads, pending-name reconciliation and deletion with the last confirmed version. Its acceptance requires a run against the own app that keeps a record another writer edited.
