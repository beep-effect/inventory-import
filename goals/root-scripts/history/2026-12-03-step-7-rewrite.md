---
type: History
title: "Step 7, the rewrite: every live mention of a root script that goes names its beep command"
description: 97 of the 98 root scripts step 8 removes each run one beep command; a codemod rewrote their live mentions in two sweeps, the Markdown and the code, with a few hand fixes beside them; records keep the old names.
from: goals/root-scripts
---

# Step 7, 2026-12-03

## The map

Each root script that step 8 removes runs one command of a CLI, and the generated page already says which: its
row in the table of the root's scripts is "`bun run beep <path>`: what it does". 97 of the 98 names map that way
(`docs:check` to `bun run beep docs check`, `check:ci` to `bun run beep check run --tier ci`, `telemetry` to
`bun run beep app telemetry up`). The 98th, `preview`, runs the app's build; step 8's `start` replaces it, so its
mentions wait for that step.

## A codemod, then two sweeps

The rewrite is a command, not a hand edit, so a sweep can be made again on a main that moved
(`docs/standards/sweeps.md`):

- **#852, the codemod:** `bun run beep scripts rewrite [--write] <files>` reads the 97 entries of
  `RemovedScripts.data.ts` and rewrites each mention in place. A `--` that handed a command its own arguments goes
  (`bun run alchemy:repin -- main` is `bun run beep vendor alchemy repin main`); the one that hands turbo its flags
  stays (`bun run beep check run --tier ci -- --filter=…`).
- **#853, by hand:** four mentions the codemod does not reach. `Journey.service.ts` starts the local stack as
  `bun run beep infra dev`, and `Release.command.ts`, `ModelGateway.test.ts` and `docs/sync-commands.md` name their
  commands.
- **#854, the Markdown sweep:** the codemod's output on every live Markdown file, in `CLAUDE.md`, `README.md`,
  `docs/`, `.claude/agents/`, packages' READMEs and the packets of active goals (62 files).
- **#880, the code sweep:** the codemod's output on 88 candidate files, 111 mentions in 55 of them: failure
  sentences, `repair:` lines, comments, tests, `.github/workflows/ci.yml` and configs. The commands page, the map
  and the ontology's generated files were written again by their commands. Main moved twice under it; each time
  main was merged in, a conflict took main's side, and the codemod and the generators ran again (one new mention
  came in, in `Decisions.command.ts`).
- **#889, by hand:** `bun run beep deps update -- --dry-run` fails, since `beep` already ends its own arguments
  with `--` and the second makes the flag positional. README, `docs/sync-commands.md` and the command's help say
  `--dry-run`.

`Release.task.ts` and `AlchemyRepin.task.ts` start `bun run check:full`, which stays at the root, so neither
changed.

## What keeps the old names

History notes, frozen `DECISIONS.md` logs, the packets of goals that are done or dropped, this goal's own packet
(it names the scripts it removes), `explorations/`, the migration SQL (held byte for byte), `packages/catalog/web`
(held for ui-grammar step 12; its one mention is `check:full`, which stays), and the fixture repository of
`DocsCheck.test.ts`, which keeps a `docs:check` script of its own.

## Seen on the way

- #876's merge driver did not run on #880's first merge of main: the branch was cut before #876, so it had no
  `.gitattributes`, and git reads attributes from the working tree, which is the branch's side. The generated page
  conflicted as text. Once the merge brought `.gitattributes` in, the driver is registered for later merges.
- Main was red twice while the code sweep waited: a decision missing its `superseded_by:` (mended on main by
  b15a4fab) and an `Assertions` test whose `git merge` had no identity on CI (#891).

## Checked

- `bun run check` on #880's final make: 222 of 222 tasks. `bun run check:changed` on #889.
- `bun run beep docs check`: the page current and the help of the three CLIs whole.
- The `-- --dry-run` failure reproduced safely as `bun run beep docs map -- --write` ("Unexpected positional
  argument"); `deps update` itself was not run, since a dropped flag there writes.
