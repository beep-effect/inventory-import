---
type: Decision
title: "A defect keeps its stack between our own ends and never in an HTTP response"
date: 2026-11-29
state: answered
reversal: "Use S.Defect() with no stack everywhere."
---

Question: whether a failure carried as data keeps its stack. The copied skill's rule 8 says
`S.Defect({ includeStack: true })`; five app sites use `S.Defect()`.

Answer: `includeStack: true` where both ends are ours and server-side or in the page (reader worker to page, the
cause of a wrapped driver error, logs). Never in an HTTP response body: the browser gets the reference only. The
skill's "In this repository" section says so against rule 8. "I chose; the agent recommended the same."

Rationale: a crash needs its location, and file paths and internals are not for anyone with a network tab.
Rejected: the stack everywhere, and no stack anywhere.

Watch: `Cause.pretty` follows a wrapped cause, so a cause field must not hold row content
(`config-and-logs.md`).
