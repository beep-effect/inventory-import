---
type: Plan
title: Commands only, plan
description: The order of the commands-only work, from the law and its ledger to the seven waves of ports, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rule, the table of what is ported and the acceptance. A step's status is `todo`, `doing` or
`done`. Progress shows as `ledgers/scripts.json` shrinking; the goal is done when it is deleted.

Step 1 is on branch `goal/commands-only`, cut from `main` at `3ce824d9`. Each later step is its own branch from
`main` and its own pull request.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | Decisions, two rounds (2026-11-29), in the decision log | Benjamin | done |
| 1 | This packet, the standard, and the law: `beep laws scripts` with today's ledger, its tests, `//#scripts:check` in the three check lines, and the `Write` hook that refuses a new script | agent | doing |
| 2 | The app's CLI (`apps/inventory/cli`, `bin.main.ts`, its `package.json` lines) and the eleven small ports of wave 2; the two imported modules become `.ts` | agent | todo |
| 3 | The two browser journeys (`grid:keys`, `two-reviewers`); CI's job calls the command; `apps/inventory/scripts/` deleted | agent | todo |
| 4 | The five hooks as `beep hook <name>`; `.claude/settings.json` calls them; `.claude/hooks/` deleted; each hook seen refusing in a session | agent | todo |
| 5 | The ontology's `bin.main.ts` with `write` and `reason`; `packages/ontology/scripts/` deleted | agent | todo |
| 6 | The workflows' places over the limit as `beep ci <step>` | agent | todo |
| 7 | Python: the patches' mutants runner, then `repin.py` (a local registry, tarballs and hashes: the largest port, proved against the present pin with `--check` and with a repin to the same commit) | agent | todo |
| 8 | Close: ledger empty and deleted, the documents name commands, `bun run check:full`, the closing note | agent | todo |
| — | An exception to the law | Benjamin | — |
| — | Merging each pull request | Benjamin | — |

Step 1 comes before any port, so no count can rise while the ports run. Steps 2 to 7 do not depend on one another
except 3 on 2 (the app's CLI must exist); Python is last because it is the largest and the least often run.

## Current blocker

None.

## Choices made along the way

- **bun runs every command.** `auth-schema.mjs` says it needs Node 22.18 for `node:sqlite`; bun 1.4.4 has the module
  (`DatabaseSync` opened and a table made, 2026-11-29), so no command keeps `node`.
- **One ledger, a number for each file.** A script file counts 1; a `package.json` counts its refused lines; a
  workflow counts its refused steps. It is the shape `ledgers/promises.json` has, so the same helper holds "only
  falls" and the comparison with `main`.
- **The new hook is a command from the start.** A `.sh` beside the other five would be a file the law refuses and
  the ledger may not gain.

## Step 1, as built

The ledger opens at 64 places in 35 files: 27 script files, 21 `package.json` lines in 4 files (15 of them the
app's, 4 the root's: `alchemy:repin`, `alchemy:check`, `dev:alchemy` and `ontology:write`), and 16 workflow places in
4 files (5 `github-script` steps in `proofs-nightly.yml`, 11 `run:` blocks over the limit, and `ci.yml`'s robot pin,
which counts twice, as a long block and as a `node -e`). The root's `dev:alchemy` runs
`node node_modules/alchemy/bin/cli.js`, a dependency's own entry: step 2 finds whether its binary can be named
instead.

The workflows are read line by line (no YAML parser is a dependency of the CLI); the header of
`Laws/internal/scriptsCode.ts` lists what that cannot see: a flow-style step, a quoted key, anchors, a `run:` given
as an expression, and `shell: python` with a short `run:`.

Proved by planting: `apps/inventory/scripts/x.mjs` and `"x": "node -e 1"` in `packages/kernel/package.json` each
failed `bun run scripts:check` with exit 1 and the line to write, and were removed. The hook's command, fed a
payload by hand, refused a new `.mjs` with exit 2 and was silent for a `.ts`, a file under `.agents/skills/`, a
ledgered file and input that is not JSON. CI's ledger step (`LEDGER_BASE`) names the new law as its eighth.

## What was not checked

- The hook refusing inside a live Claude Code session: it was fed payloads by hand. Until this is on `main`, a
  session in the primary clone runs `main`'s CLI, which has no such command; that exits 1 and the write goes ahead.

- playwright-core under bun for the two browser journeys: they run under `node` today. Step 3 finds out.
- Whether `beep hook` starts fast enough to sit on every edit: the five hooks already start bun once each.
