---
type: Decision
title: "Benjamin's confirmation of a delegated choice is a new decision with `confirms:`"
date: 2026-12-03
state: answered
reversal: "Have a command also write `confirmed_by:` into each confirmed file and hold the pair equal, as `superseded_by:` is held."
---

Question: once decisions are frozen, a "Confirmed" line can no longer be appended to a choice the orchestrator made under delegation; five such lines were appended on `main` before the freeze ([report 06](../research/06-the-adhd-run.md), idea 2). How is Benjamin's confirmation of such a choice recorded? [A decision is frozen once answered](2026-12-03-a-decision-is-frozen-once-answered.md) left this open.

Answer: a new decision file with `confirms:`. The confirmation is its own dated decision, in Benjamin's words, listing the decisions it confirms; one file may confirm many. The old files are not touched. A command prints the delegated choices that no file confirms yet. "I chose; the agent recommended the same."

Rationale: a confirmation is an event of its own date, and [a link is written once](2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md), at the end that asserts it; the far end is printed. Rejected: the same with a tool-written `confirmed_by:` on the old file (a second key the freeze must let through, for a fact a command already prints); a key on the old file alone (Benjamin's words are recorded nowhere).

Known when taken: someone who opens a delegated decision on GitHub does not see there that it was confirmed; the command says so.
