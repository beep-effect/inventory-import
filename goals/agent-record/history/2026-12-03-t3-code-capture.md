---
type: History
title: T3 Code capture and rebuild
description: The SQLite capture method, enrollment scope and Witness output for step 9.
date: 2026-12-03
---

The T3 Code adapter reads the selected `statev2.sqlite` in read-only mode. Pass its absolute path as
`--t3-database` to `bun run beep agents capture`. A project qualifies when its recorded workspace root
belongs to one enrolled repository, including a clone and its subdirectories. The reader checks ownership
in the same SQLite transaction that reads the events and provider crosswalk.

Both event tables use `SqliteChanges` on their own `sequence` column. The ledger resumes by thread and
table. The thread metadata and provider crosswalk are a separate `Rewritten` source so they remain
capturable after T3 Code compacts the event log. Capture serializes the selected rows as JSON and applies
the redactor before writing to the local outbox. A run with no matching changes writes an idle receipt.
An unreadable store writes an unparsed receipt. The flag adds T3 Code capture to that invocation.

The `t3-code@1` parser writes a session Witness and reports unread event pages for its harness. It leaves
model and effort unknown and keeps the crosswalk in evidence. The adapter covers both event tables in
the current database, as far back as T3 Code retains their rows. Cross-harness linking belongs to
agent-outcomes. Use `--harness t3-code` to select T3 Code sessions in the shared erase command.
