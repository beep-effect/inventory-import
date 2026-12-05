---
type: History
title: Replay candidates cut from failed merges
description: How `agents replay-candidates` judges linked merges, cuts a session and keeps it on the loop's prefix, and what was and was not checked.
---

`bun run beep agents replay-candidates OWNER/REPO` reads the enrolled clone's pinned first-parent `main`, the local
Witness tables and the links the [merge-links step](../../agent-outcomes/history/2026-12-03-merge-links.md) builds. It
judges only merges a session is linked to by its own git facts. A merge a later `main` commit reverts is failed. If no
commit reverts it, the rework command's thirty-day reading decides. A reading of `Unknown`, a failed run or a reading of
another merge counts that merge as not judged, never as a success.

For each failed merge with exactly one linked session, the cut reads that session's redacted segments, by the digests
its session row names, from the local record (`--data`: `outbox/` and `sent/`). It checks each segment against its
digest and keeps the text as a `ReplayCandidate`. The candidate goes to the Worker under
`loop/candidates/<repository>/<merge>/<harness>-<session id in URL-safe base64>.json`, and the Worker names the key. A
key already kept is left as it was, so a second run over the same record writes nothing new. A merge with several
linked sessions, missing segments, a digest mismatch or bytes that are not text is printed with its reason. The
command writes no file in the checkout.

The Worker's loop group answers only to `AGENT_LOOP`
([the loop writes with its own credential](../../../explorations/agent-metrics/decisions/2026-12-04-the-loop-writes-with-its-own-credential.md)).
That credential lists, reads and writes once under `loop/`, and it opens neither the evidence nor the rebuild group.
The command reads `AGENT_LOOP` from its environment, and the Worker origin from `--worker`, the enrollment, or
`AGENT_RECORD_WORKER`.

Checked by tests: an invented record whose session text is a planted marker string yields one candidate and three
merges not cut, each with its reason. A second run writes nothing new, and the printed lines carry no marker. In a
local isolate with a local bucket, the Worker keeps a candidate once, lists and reads it back, refuses a key outside
`loop/`, refuses the rebuild credential, and refuses the loop credential on the rebuild group.

Not done here: the `AGENT_LOOP` secret, the Worker deploy and the weekly timer are Benjamin's or a later step's.
`agents erase` does not yet remove a session's candidates from `loop/`. The command has not been run against the
real record.
