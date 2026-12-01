---
type: Decision
title: "docs/commands.md is generated from the CLIs' own registries"
date: 2026-12-01
state: answered
reversal: "Delete the generator and its refusal in docs:check; the last generated page becomes hand-written again."
---

Question: step 7's count fails, and the file most of its conflicts share is `docs/commands.md` (17 of the 50 merges
after step 7 conflicted in bookkeeping only, many of them there; of the latest 50, four of five). Each new law adds
its words to the one line of `bun run check`, and two lanes that each add one, or change a row beside it, conflict.
What should hold that page?

Answer: `docs/commands.md` is generated. A command writes it from the CLIs' own registries, where each command's
words sit beside the command, and `docs:check` refuses a copy that is out of date. Lanes stop editing it by hand; a
person reads the same page. "I chose; the agent recommended the same."

Rationale: the words of a command change with the command, in the file a lane already edits, so two lanes adding two
commands touch two files, and the page is written from them. Rejected: keeping the page by hand with a rule against
long rows (every new law still edits the same row), and a merge driver (a No-go of the brief).
