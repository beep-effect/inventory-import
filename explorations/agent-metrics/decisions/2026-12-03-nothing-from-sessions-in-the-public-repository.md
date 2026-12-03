---
type: Decision
title: "Nothing cut from agent sessions appears in this public repository or on its pull requests"
date: 2026-12-03
state: answered
reversal: "Allow redacted excerpts to be committed, or move session-derived files to a private companion repository."
---

Question: this repository is public. May anything cut from agent sessions (a replay test made from a session, a "this machine sent nothing" alert, a briefing of past failures) appear in the repository or on its pull requests?

Answer: never; the private store only. Everything derived from sessions stays on the private R2 store. A person promotes a finding into the repository by rewriting it without session content (a test, a rule, a doc line). Pull requests carry no coverage or machine notes. "I chose; the agent recommended the same."

Rationale: with [whole sessions shared](2026-12-03-redacted-transcripts-are-shared.md), a redaction would otherwise be the only thing between a prompt and the public. Rejected: a private companion repository (reviews and history for fixtures, and one more repository to keep in step); redacted content committed here (the fastest loop).

What follows: a replay fixture the out-of-band agent cuts is a candidate on R2, not a draft pull request; a coverage or liveness alert is private; the pull-request footer gains no line about what was collected.
