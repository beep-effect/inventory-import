---
type: Decision
title: "What a package.json line that runs a tool does is said in the commands page's prose"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/CommandsPage.data.ts
  - packages/tooling/tool/cli/src/commands/Docs/CommandsPage.schema.ts
---

Asked by dialog on 2026-12-03, through the orchestrator, while building step 6 of `goals/root-scripts`. I chose; the
agent recommended the same.

- Question: step 6 generates `docs/commands.md` from `--help`
  ([--help is the source](2026-12-03-help-is-the-source-of-the-commands-documentation.md)) and drops the 27
  hand-typed rows of the `package.json` lines that run a tool and no command of a CLI: the root's `dev`, `build`,
  `test`, `format`, `db:reset`, `preview`, `telemetry`, and the app's and the model Worker's `check`, `lint` and
  `test` lines. `--help` cannot carry them. Where does what they say go?
- Answer: "Prose on the page (Recommended)". The page generates a table for each `package.json` it covers (the
  root's, `apps/inventory`'s, `apps/model`'s): each name and its line, with the description of the CLI command the
  line runs, when it runs one. What the 27 rows said moves into the page's own prose, under headings, so no command
  cell is typed by hand and nothing is lost.
- Rejected: the rows kept as a hand-written table beside the generated ones (command cells typed by hand, against
  the goal's acceptance); each row's words moved to the document of its subject and linked (the page stops being the
  one place to look).
- Where: `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.*`, `docs/commands.md`.
- Reverse: a hand-written table of those lines returns beside the generated ones.
