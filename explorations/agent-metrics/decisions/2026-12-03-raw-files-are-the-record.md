---
type: Decision
title: "Each harness's own files, secret-stripped, are the record; every table is rebuilt from them"
date: 2026-12-03
state: answered
reversal: "Parse on the machine into one neutral schema and stop uploading raw files; what is already uploaded stays readable."
---

Question: what is the record itself: each harness's own files as written (secret-stripped), or a neutral model we parse them into? Four of the six ADHD lanes arrived at the first unasked ([report 03](../research/03-the-adhd-run.md)). Codex deletes its JSONL rollouts after about 8 days and T3 compacts its database, so what is not captured raw is gone.

Answer: raw files, with the tables rebuilt. The harness's own bytes, secret-stripped, are what is kept on R2. Every table (sessions, turns, tool calls) is rebuilt from them by a versioned parser, and a file no parser reads is a counted "unread" row. "I chose; the agent recommended the same."

Rationale: it is what [all of the data](2026-12-03-all-of-the-data.md) needs: a field no schema names yet is still there, and a parser fault or a new field is mended by a rebuild. beep-effect parsed two harnesses and could not go back for the rest. It costs storage (about 80 GB on one machine today) and keeps private formats in the record, which [the record is files on R2](2026-12-03-the-record-is-files-on-r2.md) allowed for JSONL. Rejected: a neutral model only (a dropped field is lost for good); both, with raw kept 90 days (a fault found later cannot be repaired).

What the attack on this direction added, and this answer takes with it: each source declares how it is captured (an append-only file by byte offset, a file rewritten in place as a whole snapshot, a SQLite store by its own change column with a tombstone for a key that has gone); a harness database's sign-in, device and search-index tables are left out by name; one run seen by the orchestrator, the harness and the proxy stays one row each, and "these are the same run" is a separate claim with its rule and its evidence, never a merge at collection.

Not settled by this: how a redaction miss already uploaded is erased; whether the proxy is made to keep a record.
