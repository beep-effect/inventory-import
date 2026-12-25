---
type: Decision
title: "A machine collects only the sessions of the repositories it has enrolled"
date: 2026-12-03
state: superseded
reversal: "Collect every session on the machine, with its repository as a field."
superseded_by:
  - "explorations/agent-metrics/decisions/2026-12-24-every-thread-is-kept-in-its-owners-store"
---

Question: which sessions on a machine are collected at all? The harness folders hold every project's sessions, not only this repository's: 2,882 Claude Code project folders on one machine, 59 of them inventory-import (client work and beep-effect are among the rest).

Answer: enrolled repositories only. A machine lists the repositories it sends for (inventory-import first). A session is collected when its working directory or git remote is one of them; everything else is never read past that check and never leaves the machine. Adding beep-effect later is one line. "I chose; the agent recommended the same."

Rationale: [whole sessions are shared](2026-12-03-redacted-transcripts-are-shared.md), so what is in scope has to be a list someone wrote, not everything a harness happened to keep. "[All of the data](2026-12-03-all-of-the-data.md)" is all of an enrolled repository's sessions. Rejected: everything on the machine (client and personal sessions in the shared store, kept apart only by redaction and by who may read); everything indexed locally and only the enrolled part uploaded (two stores to keep straight).

Not settled by this: a session that starts in an enrolled repository and wanders into another is collected whole; a session that starts elsewhere and enters an enrolled one is not. The worktree folders (`.claude/worktrees`, `.t3/worktrees`, the scratch copies) count as the repository whose remote they carry.
