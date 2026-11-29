---
type: Decision
title: "An entry that reached main before the freeze stays in its log"
date: 2026-11-29
state: answered
reversal: "Run `bun run beep decisions move --base <the commit the freeze branch was cut from>` on the freeze branch and write frozen.json again."
---

Question: while pull request 172 (the freeze) was open, `main` added entries to
`explorations/ideal-architecture/DECISIONS.md` and `explorations/fallow/DECISIONS.md` (pull requests 158, 160, 162 and
163's rounds). The session orchestrating the goals asked that each be moved into its own `decisions/` file. Are they
moved, or left?

Answer: left in the log as written. The freeze is where the log stands on `main` when 172 merges, and `frozen.json`
holds those hashes. "I chose; the agent recommended the same."

Rationale: the logs were frozen word for word so no link breaks, and other pull requests already cite these entries
in the log. Rejected: moving them, which sets the freeze back to where the branch was cut, deletes lines from logs on
`main`, and leaves a document that cites them pointing at text that has moved.
