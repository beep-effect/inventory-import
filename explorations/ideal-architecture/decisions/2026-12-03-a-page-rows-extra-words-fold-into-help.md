---
type: Decision
title: "Where a command's page row said more than its --help, the words fold into its description"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, through the orchestrator, while building step 6 of `goals/root-scripts`. I chose; the
agent recommended the same.

- Question: 126 commands of `beep` carry a row of `docs/commands.md` (`CommandsRows`) whose text often says more than
  the command's `--help` description (what `check:full` runs, the lines `check profile` prints, the parts of
  `docs check`). Step 6 removes the rows. What happens to the extra words?
- Answer: "Fold into --help (Recommended)". Where a row says more, the command's description becomes the fuller text,
  and its one-line description becomes its `Command.withShortDescription`, which its parent's `--help` lists. `--help`
  stays the one source and loses nothing; a long help page grows longer.
- Rejected: the rows dropped and the page left with each command's current description (their words lost).
- Where: the commands of `packages/tooling/tool/cli/src/commands/`, `docs/commands.md`.
- Reverse: the fuller text leaves the descriptions; the rows return beside the commands.
