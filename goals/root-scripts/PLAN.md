---
type: Plan
title: "root-scripts, plan"
description: "The steps that cut the root package.json to 16 scripts: a proof that turbo caches a law as a package task, the move of the 75 law tasks, the forwarding groups, help text with its law, the generated page, the rewrite of every live mention, the cut with the closed list and the hook's redirect, and the close."
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. The packet was written on 2026-12-03 from a census at `7ed6612a`
(six read-only readers). No step is built yet, and none starts until Benjamin says so.

| # | Step | Built on | Needs first | Status |
| --- | --- | --- | --- | --- |
| 1 | The proof: one law (`words`) as a turbo task of the tooling package, its inputs repository-wide. It replays from cache when nothing changed and re-runs when a file it reads changes; `check run` finds it. If turbo cannot do this, stop: the question returns to **Benjamin** | `turbo.json`, `packages/tooling/tool/cli/turbo.json`, `CheckLaws.command.ts` | nothing | done |
| 2 | The move: the other 74 law tasks and their script lines go to the tooling package. `rootLaws()`, the `tasks` rule of `config-sync`, `CommandsPage.check.ts`, `CheckPackages.test.ts`, `registry-order`, the 11 `dependsOn` on `patches:installed`, `CreatePackage.data.ts`, and the `laws` job of `ci.yml` and `proofs-nightly.yml` follow. The law names each tier prints are compared before and after | step 1 | step 1 | done |
| 3 | The forwarding groups: `beep app ...` and `beep ontology ...` pass their arguments to those CLIs; schema, then service, then code; inside the start-up budget. `docs/standards/commands-only.md`, "Run as", amended | `Groups.command.ts`, `apps/inventory/cli`, `packages/ontology` | nothing | done |
| 4 | Commands for the tool lines that have none: `typecheck`, `proofs`, `proofs:nightly`, `format:check`, `sort-imports`, `type-imports`, `deps:lint`, `deps:outdated`, `configs:check`, `dev:alchemy`, `scratch:serve`, and `assertions:check`'s oxlint half, each a beep command that runs what the line ran | the 25 lines the census lists as not through the CLI | nothing | done |
| 5 | Help text: a description for every command, flag and argument of the three CLIs (the `check` group and its eight children first) and one example for each command; `docs check` refuses one without, with a test | `Check.command.ts`, the `CommandsRows` annotations | steps 3 and 4 | done |
| 6 | The page: `docs/commands.md` generated from the help text, each path derived from the tree; the hand-typed `command` cells and the 27 `scriptRows` go | `CommandsPage.*` | step 5 | done |
| 7 | The rewrite: every live mention of a name that will go moves to its beep path: `CLAUDE.md` (with its table of the 16), `AGENTS.md`, `README.md`, `docs/`, `.claude/agents/`, `.github/`, the failure sentences and `repair:` lines of `packages/tooling` and the apps, the packets of `active` goals. `Release.task.ts`, `AlchemyRepin.task.ts` and `Journey.service.ts` start commands by their new paths. About 434 mentions in 140 files at the census | the census's table | steps 2 to 6 | done |
| 8 | The cut: the root `package.json` holds the 16; `start` replaces `preview`, `db:migrate` forwards to the app. `scripts:check` holds the list closed, with a test. The Bash hook answers a removed name with its command, with a test. `docs/laws.md` and the standard say both | `Scripts.check.ts`, the `hook bash` command | step 7 | done |
| 9 | Close: every acceptance line run by a reader who did not write the step; `bun run start` seen in the headless browser with the sample file through to the review; the closing note | everything above | step 8 | done [closure](history/2026-12-03-root-scripts-closure.md) |

Steps 3 and 4 touch no file of steps 1 and 2 and can run beside them. Steps 7 and 8 are sweeps: each waits for a
quiet `main` and is one pull request.

## What the census left unchecked

- **Whether turbo caches a package task whose inputs lie outside the package.** Step 1 exists to settle it.
- **Whether `vite preview` runs the built Worker in workerd.** It bears on what `start` promises; step 8 reads it.
- **Which mentions of `preview` and `dev:*` mean the app's own `package.json` line**, not the root's. The count of 434
  overstates them.
- **Flags of the leaf commands under `laws`, `ci`, `patches` and `vendor`** were not opened for blank descriptions.
- **The effect/cli API for an example in `--help`.** No command uses one today; step 5 reads the v4 source first.
