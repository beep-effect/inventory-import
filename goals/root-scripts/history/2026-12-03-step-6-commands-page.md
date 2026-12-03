---
type: History
title: "Step 6, the page: docs/commands.md generated from the three CLIs' help and the package.json lines"
description: The page's 126 hand-written row annotations are gone; every cell is the help's or a package.json line's, a tool line's words are the page's prose, a row's extra words moved into its command's --help, and docs check refuses a law whose line runs no command.
from: goals/root-scripts
---

# Step 6, 2026-12-03

## Two questions, answered by dialog

Benjamin answered both through the orchestrator, each the recommended option:

- [A tool line's words are prose on the page](../../../explorations/ideal-architecture/decisions/2026-12-03-a-tool-lines-words-are-prose-on-the-commands-page.md):
  a `package.json` line that runs a tool and no command of a CLI has a generated row ("Runs `vite`"), and what it is
  for is said under its table, in `CommandsPage.data.ts`, as a list after "More on these lines".
- [A page row's extra words fold into `--help`](../../../explorations/ideal-architecture/decisions/2026-12-03-a-page-rows-extra-words-fold-into-help.md):
  where a row said more than its command's description, the command now has the fuller text as its description and
  its old one line as `Command.withShortDescription`, the line the parent's listing shows.

## What the page is made of

- **Each CLI's section** (`bun run beep`, `bun run beep app`, `bun run beep ontology`): a table of its root's
  commands, then a table for each group with every command under it, each command's line from the CLI's door and its
  `--help` description. An unlisted command (`help-tree`) is left out, as `--help` leaves it out.
- **The tables of scripts** of the root, `apps/inventory` and `apps/model`: each line by name with what the command it
  runs does. A line is read part by part (`a && b`), through a CLI's entry (`bun <entry> <words>`), its bin
  (`beep-cli`), or another package's script (`bun run --cwd <folder> <script>`). A part that runs a tool is shown as
  its own words.
- **The laws of `bun run check`**: each law of the tooling package's `turbo.json` with what the command its line runs
  holds. A law whose line runs no command of a CLI is refused (`LawUnresolved`); none is, today.

`docs check` starts the app's and the ontology's CLIs once (`helpTargets`), and reads both the page and the help law
from those trees.

## What went

- The 121 `Command.annotate(CommandsRows, [...])` blocks (126 rows), and `CommandsRow`, `CommandsRows` and
  `CommandsTable` with them.
- The 27 hand-written script rows of `CommandsPage.data.ts`; their words are the prose after each table.
- A sub-agent folded the rows into the help: 85 commands have a fuller description with their old line as the short
  one; 36 kept theirs, the row saying nothing more. Two sentences of `docs commands`' row described the annotations
  this step removes and were dropped.

## Checked

- `test/CommandsPage.test.ts` (8): a line through an entry, a bin and `bun run --cwd`, part by part; a script table;
  a CLI's sections; the laws' table with a law that runs a tool refused; a cell's pipes escaped; the first differing
  line; a page stale, written, then current.
- `bun run beep docs commands --write`: 409 rows. `bun run beep docs check`: every part OK, the page current and the
  help of 3 CLIs whole (194 commands).
- The page read through: each section, the laws' table, the package tables and the prose after them.
