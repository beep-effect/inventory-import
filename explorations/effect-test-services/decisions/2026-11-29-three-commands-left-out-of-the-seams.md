---
type: Decision
title: "check changed, decisions list and the pr commands get no console test"
date: 2026-11-29
state: answered
reversal: "Add a Command.runWith test, read through TestConsole, for each of the three in pull request 5."
---

Question: the answer "command output tested at the seams" named six commands that print outside `emit`. The agent
wrote that list, and the inventory (research 03) had classed three of them, `check changed`, `decisions list` and
the `pr` commands, as the wrong place for a console test: their words are already tested as pure functions, and the
command only prints the result. Are those three in?

Answer: no. Pull request 5 tests `emit`, `check run`, `check affects`, `laws scripts-hook`, `infra`, the root
command and `bin.main.ts`. "I chose; the agent recommended the same."

Rationale: a console test would check the same words again through a temporary repository, and a GitHub stand-in
for `pr`. Rejected: keeping all six, which would also prove each command's flags are wired to its function.

Corrects the list in [command output tested at the seams](2026-11-29-command-output-tested-at-the-seams.md).
