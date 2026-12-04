---
type: History
title: Codex capture and rebuild
description: Capture scope, evidence and receipts for the Codex adapter in step 9.
date: 2026-12-03
---

Pass an absolute Codex home as `--codex-home` to `bun run beep agents capture`. The reader opens
`state_5.sqlite` and `thread_history_1.sqlite` read-only. It checks a thread's recorded working directory
against the enrolled clones and their subdirectories before reading its history. An ambiguous clone is excluded.

The state reader keeps the native thread row and its outgoing edges to other enrolled threads as whole
evidence. The history reader resumes each thread's items, turns and realtime items from that table's
rollout ordinals. A resumed item's update ordinal advances the cursor even if its original creation
ordinal stays the same. The reader also keeps complete lines from a surviving rollout linked to the same enrolled thread.
Rebuild groups the local sources under one Codex observation.

The `codex@1` session Witness records the settings held by the thread, with missing settings left unknown.
The rebuild reports Codex unread pages and unparsed sources separately. The existing shared erase command
can select a Codex session with `--harness codex`.
