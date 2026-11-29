---
type: Decision
title: "The app's logs reach TestConsole in server tests, through TestFetch"
date: 2026-11-29
state: answered
reversal: "Take the Console out of TestFetch; the log tests that read through HTTP are deleted with it."
---

Question: server tests cannot see the app's logs, which print unread to the real console. Should they reach
`TestConsole`?

Answer: yes. The shared harness (`TestFetch`) hands the app the test's `Console`. A refused request's log is then
tested to name who acted and what failed and to hold no secret, and a dying request to be reported once, as
`docs/standards/config-and-logs.md` asks. "I chose; the agent recommended the same."

Rationale: one change in the harness; the standard's check stops being a reading by eye. Rejected: testing only
exported log functions (nothing checked through HTTP); `LOG_LEVEL: "None"` (quiet, and nothing asserted).
