---
type: Decision
title: "NotSignedIn keeps its tag and gains a cause"
date: 2026-11-29
state: answered
governs:
  - packages/kernel/src/AccessError.errors.ts#NotSignedInCause
reversal: "Remove the field; one sentence for both cases."
---

Question: whether `NotSignedIn` is split. It covers no session, and a page that belongs to another member than the
session's; the person reads "We could not tell who you are" for both, and a trace cannot tell them apart.

Answer: one error with its tag and status, and a bounded cause (no session, another member). The second case reads
"You are signed in as someone else in this browser. Reload to carry on as them". "I chose; the agent recommended the
same."

Rationale: traces, logs and words tell the cases apart with no change to the API's list of errors. Rejected: two
tagged errors (every handler, client match and API document naming it changes), and leaving it.
