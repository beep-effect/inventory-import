---
type: History
title: "Step 7, a package's own encoded:write, read from real runs"
description: What #793 and its fix #817 replay on CI, counted from the runs after them, with the run numbers.
from: goals/ci-cache
---

# Step 7, read from real runs

Benjamin chose a package's own `encoded:write` (the
[decision](../../../explorations/ideal-architecture/decisions/2026-12-03-each-package-writes-its-own-encoded-drift-test.md))
and asked for the replays on a change to one package, counted from a real run. Every count below is turbo's own
"N cached, M total" line from the job's log, or its `--summarize` file in the run's `turbo-runs-*` artifact.

## What was built

- **#793** (merged as f4d278fa): `beep laws encoded --write --package .` writes one package's drift test, each package
  with a `check` has the `encoded:write` script (`config-sync` writes it, `create-package` gives it), and the root
  `turbo.json` has a package task `encoded:write` that `check`, `test` and `build` wait for.
- **#817** (merged as 2022dedb): a fix found by reading the first runs after #793. The package task depended on
  `@beep/repo-cli#transit`, so any change to the CLI gave every package's `encoded:write`, and with it its `check`,
  `test` and `build`, a new hash. It now hashes only the 26 CLI files that `Encoded.check.ts` imports, and the two
  workspace packages they import (`@beep/identity`, `@beep/schema`) through their own `transit`. `TurboCache.test.ts`
  holds the list to the imports. `check` keeps its own dependency on the CLI's `transit`: a package's check runs the
  CLI's commands, so a CLI change re-runs every check, and is meant to.

## The runs after #793, before #817

Main's run 47088030187 (6c388dcd) wrote: its `rest` job ran 132 tasks, 34 of them `encoded:write`, 0 cached.

| Pull request | Run | What it changes | `rest` replayed | Why |
| --- | --- | --- | --- | --- |
| #802 | 47090510886 | `bun.lock` | 0 of 132 | the lockfile is in every task's hash, as it should be |
| #808 | 47092699397 | `packages/tooling/tool` | 29 of 132 | only `lint`: every `encoded:write` had a new hash through `@beep/repo-cli#transit` |
| #807 | 47092671471 | `packages/tooling/tool` | 27 of 132 | the same |

`@beep/csv#encoded:write` read the same files in both runs and main's; its hash changed only through the CLI's
`transit`. That is what #817 fixes.

## The runs after #817

Main's run 47099154406 (b25e7f48, created 11:46, finished 12:01) wrote, `local:rw,remote:rw`, 0 cached in each job.

**A change to the CLI outside the writer's files.** #823 (run 47101643756) changes five files under
`packages/tooling/tool/cli/src/commands/Ci/`, their tests, a workflow and documents.

| Job | Replayed |
| --- | --- |
| Check, test and build (`rest`) | 97 of 136 |
| The catalog's screens | 3 of 5 |
| Slow tests and the data grid | 5 of 8 |
| The model's proofs | 2 of 3 |
| The search of the model | 1 of 3 |
| The model against the review region | 1 of 9 |
| The root laws | 0 of 74 |

`rest`, by task, from its summary: every `check` ran (35), as it must; of the rest, only the CLI's own
`encoded:write`, `lint`, `test` and its `patches:installed` ran. The other 34 `encoded:write`, 32 `test`, 30 `lint`
and the one `build` replayed. #807 and #808 had replayed 27 and 29 of 132 on the same kind of change.

The root laws replay nothing here because the pull request changes files they read; 46 of them are never replayed
(`cache: false`).

**A change to one package.** #828 (run 47104806144, passed) changes `apps/inventory` only: its `package.json`,
`tsconfig.node.json` and `vitest.slow.config.ts`, and a PLAN. Its merge was with a main that had written (47102823921
at ada1b2da, `local:rw,remote:rw`, finished 12:20).

| Job | Replayed |
| --- | --- |
| Check, test and build (`rest`) | 129 of 136 |
| The catalog's screens | 4 of 5 |
| Slow tests and the data grid | 5 of 8 |
| The model's proofs | 2 of 3 |
| The search of the model | 1 of 3 |
| The model against the review region | 8 of 9 |
| The root laws | 8 of 74 |

`rest`, by task: the app's own five (`encoded:write`, `check`, `lint`, `test`, `build`) ran, and two of the CLI's:
`patches:installed`, which is never replayed, and `test`, whose inputs name every workspace's `package.json` on
purpose (`TurboCache.test.ts`: its tests read them). The other 34 packages' `encoded:write`, `check` and `lint`, 31
`test`s, replayed. Step 6's estimate for a leaf package was 108 to 111 of 114; before step 7, 31 to 43.

**A documents-only change, after a main that wrote.** #826 (run 47103556916) changes one history file. Its merge was
with ada1b2da, whose laws job had finished (12:15:23) before this one started. `rest`, `web`, `slow` and the model
jobs ran no turbo task (`documents=true`). The laws replayed 24 of 74: of the 28 that can be replayed, every one but
`docs`, `format`, `keys` and `conflict-markers`, which read Markdown files and so read the one it changed. The other
46 compare a ledger with main's and are never replayed (`cache: false`).

## What is left as it is

- A change to the lockfile replays nothing (#802). turbo puts the external dependencies' hash in every task.
- A change to one of the 26 writer files, or to `@beep/identity` or `@beep/schema`, re-runs every package's `check`,
  `test` and `build`. Those files decide what each drift test says.
- Few mains write (step 6's notes): at today's pace of merges most of main's push runs are replaced while they wait.
  Since a package's tasks now replay across mains until their own closure changes, one write serves the pull requests
  after it, so this needs no change.
