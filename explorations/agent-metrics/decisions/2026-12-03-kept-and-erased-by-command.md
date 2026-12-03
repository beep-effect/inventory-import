---
type: Decision
title: "The record does not expire; a command erases a session or a secret and leaves a tombstone"
date: 2026-12-03
state: answered
reversal: "Expire raw content after a set time, or encrypt each session with a key of its own."
---

Question: how long is the record kept, and how is something erased? Enrolled sessions are work on a public repository; R2 storage costs about $0.015 a GB a month, so this repository's sessions cost well under a dollar a month.

Answer: kept, and erased by command. Nothing expires. An erase command, given a session or a secret's fingerprint, deletes the raw objects through the Worker, rebuilds the tables without them, and leaves a tombstone saying what was erased and why, never the value. A person leaving can have their sessions erased the same way. "I chose; the agent recommended the same."

Rationale: it settles how long content is kept and how a redaction miss is erased, left open by [whole sessions are shared](2026-12-03-redacted-transcripts-are-shared.md) and [redaction replaces and counts](2026-12-03-redaction-replaces-and-counts.md). A rebuild and a replay over old sessions both need the raw files. Rejected: raw content deleted after a year; a key per session held outside the bucket (the strongest erase, and a second system every reader depends on).

What follows: the Worker appends for a writer and deletes only for the erase command, under a token of its own.
