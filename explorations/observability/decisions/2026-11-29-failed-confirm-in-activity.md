---
type: Decision
title: "A Confirm or take-back that fails on our side leaves an Activity entry"
date: 2026-11-29
state: answered
reversal: "Stop writing the entry; the log line and the trace remain."
---

Question: whether a failure is ever stored. No row records one, so Activity is silent when a Confirm or a take-back
dies and nothing was written.

Answer: yes: an Activity entry such as "Import of 149 items: failed on our side, nothing was written", with the
reference, written outside the failed transaction. "I chose; the agent recommended the same."

Rationale: the person and their colleagues see that it was tried and that the stored data is unchanged, which
`after-confirm.md` otherwise does not cover. Rejected: log and trace only, and deferring it.

Open under it: the entry's exact words and its place in the Activity model, which are Benjamin's.
