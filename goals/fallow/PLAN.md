---
type: Plan
title: "fallow, plan"
description: The steps of the fallow goal in two pull requests, their status, and the numbers measured along the way.
from: explorations/fallow
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/fallow/BRIEF.md) holds the sketch.
Status is `todo`, `doing` or `done`. Pull request 1 is built on the branch `explore/fallow`.

| # | Step | PR | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Pin `fallow` and `fallow-similar-code` 3.51.0 in the root catalog | 1 | nothing | done |
| 2 | `.fallowrc.jsonc` from research 01 §9, without its two package ignores; re-measure | 1 | 1 | done ("Measured" below) |
| 3 | Skills in `.agents/skills` with links; MCP server in `.mcp.json` and `.codex/config.toml`; a row in `docs/agents.md` | 1 | 1 | done |
| 4 | `fallow.yml` on pull requests, advisory: the audit in fallow's comment and check run; the security candidates in a sticky comment the workflow writes, since the Action posts none for `security` | 1 | 2 | built; seen on CI waits on the push |
| 5 | Nightly mutation and similar-code jobs (in `fallow.yml`, not `proofs-nightly.yml`, which opens an issue on a failure); time one run of each | 1 | 2 | built; the workstation's mutation timing is below; CI's waits on the merge |
| 6 | Badge job and `badges` branch; README link | 1 | 2 | built; the branch is written by the first push to main after the merge |
| 7 | Delete the confirmed-unused files and dependencies | 2 | PR 1 merged | done on `fallow/sweep`: `dead-code` reports 0 unused files and dependencies, 0 unlisted dependencies and binaries (51 issues left, from 61) |
| 8 | Break the value cycles; allow `Otlp` ↔ `Telemetry` with its reason | 2 | PR 1 merged | todo |
| 9 | Type-aware coverage: all 26 projects; `type-aware-require` in the Action | 2 | PR 1 merged | todo |
| 10 | Gate on new dead code, dependency and cycle findings | 2 | 7 to 9 | todo |

Benjamin's: running `fallow similar-code setup --local` once on DankStation (decision 6). The `workflow_dispatch`
runs of step 5 and the first run of step 6 need the workflows on `main` or a push of the branch, so they happen after
PR 1 is pushed.

## Measured

On the branch rebased onto main at `565dcaeb`, with `.fallowrc.jsonc` as committed (fallow 3.51.0, 2026-11-29):

| Analysis | Without config (research 01) | With config |
| --- | --- | --- |
| `dead-code` issues | 593 | 61: 1 unused file, 11 unused exports, 3 unused types, 5 unused dependencies, 2 unlisted, 2 unlisted binaries, 3 unused class members, 1 unused namespace member, 1 unused component prop, 3 duplicate exports, 29 cycles |
| `dupes` | 6.95 %, 309 clone groups | 1.58 %, 129 clone groups |
| `health --score` | 63.6 (C) | 74.2 (B); the largest penalties are cycles and unit size |
| `security` | 17 candidates | 17 candidates (the config does not scope them) |
| `audit --base origin/main` | | 28 s on the workstation; verdict `warn` |

The two package ignores of the draft were not needed: without them `packages/tooling/tool` still reports 4 findings,
so nothing was hidden. The warning they silenced, that `packages/*` also matches the folders `packages/foundation` and
`packages/tooling`, is silenced instead by naming those folders' absent `package.json` in `ignorePatterns`, which hides
no source; `fallow doctor` reports `ready`. `effect.schemaExportsAsTypes` was dropped: with `ignoreExportsUsedInFile`
it changed nothing (61 either way).

The skills are the pointer files `fallow agent install --harness codex --without mcp --without hooks --without guide`
writes. Each points at `node_modules/fallow/skills/`, so the skill always matches the pinned version. The MCP server
runs `node_modules/.bin/fallow-mcp` from the repository's root (`git rev-parse --show-toplevel`, so a session in a
subfolder finds it), the catalog's version with its companion, and answers `tools/list` with 45 tools.
In Claude Code, `fix_apply` and `submit_feedback` are denied in `.claude/settings.json`; in Codex they are in
`disabled_tools`.

### Mutation, a sample on the workstation

`fallow mutation --root packages/catalog/model --all --runner-project fast --reach-selection on --max-mutants 20
--setup-timeout 10m` ran for 406 s. Of 9,432 mutants it ran 20: 7 killed, 7 survived and 6 runtime errors (all on
`SheetLayout.rules.ts` lines 194 and 198); 2,970 have no test that reaches them. The default 120 s setup timeout is
too short: the first run of the fast suite under fallow's runner takes longer.

The run reports itself as partial. Its first run of the suite fails four tests of `StoryCoverage.test.ts` and one of
`WaitedRows.property.test.ts`, which pass under `bun run test`. `StoryCoverage` reads the model's story files from
disk, and fallow's copy does not hold them where the test looks. Until fallow's runner can see those files, its
mutation score for this package rests on a suite with five tests missing. The nightly job runs each package for at
most 55 minutes and keeps fallow's result cache between nights, so each night goes on to mutants not yet answered;
its report says the same.
