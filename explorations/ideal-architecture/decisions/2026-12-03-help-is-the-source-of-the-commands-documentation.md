---
type: Decision
title: "--help is the source of the commands' documentation, and no skill lists them"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/Help.schema.ts
  - packages/tooling/tool/cli/src/commands/Docs/CommandsPage.schema.ts
  - packages/foundation/primitive/cli-help/src/HelpTree.schema.ts
---

The census of 2026-12-03 found `beep check` and its eight children with no description in `--help` (their text lives
only in the rows that feed `docs/commands.md`), every positional argument under `check` blank, and no command with a
usage example. Asked by dialog on 2026-12-03, in two questions. I chose; the agent recommended the same in both.

- Question: how are the commands documented once `--help` is the way in?
- Answer: "--help is the source (Recommended)". Every command, flag and argument carries a description, and every
  command at least one example, in the CLI itself; `docs:check` refuses one without. `docs/commands.md` is generated
  from that text, with the `bun run beep ...` path derived from the command tree, so the hand-typed `command` cells
  go. This refines [the commands page is generated](../../merge-conflicts/decisions/2026-12-01-commands-page-generated.md).
  `CLAUDE.md` keeps one small table: the root names, and "everything else: `bun run beep --help`".
- Rejected: `--help` alone with `docs/commands.md` deleted (nothing to read or search without running the CLI); the
  page kept as it is with its rows rewritten by hand (two texts that drift).
- Question: is there a skill for the commands?
- Answer: "No skill (Recommended)". A skill listing commands is a third copy, and no law reads a `SKILL.md`.
- Rejected: a thin skill that says only how to find a command; a skill whose reference is generated from the tree.
- The start-up budget on `beep laws --help` (quality-shortlist-build, 2026-12-01) still holds.
- Reverse: the rows return beside the commands; a skill is added under `.agents/skills/`.
