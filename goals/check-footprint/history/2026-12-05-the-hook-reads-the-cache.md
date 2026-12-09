---
type: History
title: The hook reads the shared cache
description: Step 7, the pre-push hook's turbo steps reading the workstation's shared cache and writing nothing to it, the REPLAYED lines that count what each step and the push replayed, what the dry runs showed, and the host command still to run for the acceptance line.
date: 2026-12-05
---

# The hook reads the shared cache

Step 7, by [the decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md):
read the shared cache, write nothing. It is built on the hook's lease folder of step 2
([the hook cleans up](2026-12-05-the-hook-cleans-up.md), pull request 1149) and changes none of its leases, sweep or
process marks.

## First implementation

- **The shared cache** is the folder the workstation's shell names in `TURBO_CACHE_DIR` (set in the login shell's
  environment and in the session's `environment.d`), which `bun run check` reads and writes. Turbo takes it from the
  variable; nothing in the repository names the folder.
- **Before.** Every step got a stripped environment (`PrePushProcess.task.ts`) with `TURBO_CACHE=local:rw` and no
  `TURBO_CACHE_DIR`, and ran with the clone's own home, so turbo kept its cache in the clone's `.turbo/cache`, removed
  with the clone: the "Local Turbo replays are scoped to that run" of `docs/publication.md`.
- **Now.** The hook reads its own `TURBO_CACHE_DIR` once a step (`prePushCache`, `PrePushPlan.task.ts`) into a
  `PushCache` (`PrePushCache.schema.ts`): `Shared` with the folder when it is an absolute path, `Own` otherwise. A
  step is told `TURBO_CACHE=local:r` and `TURBO_CACHE_DIR=<folder>` for `Shared`, and `TURBO_CACHE=local:rw` as before
  for `Own` (a relative folder would be read from the clone's root, which the clone removes). The step's own variables
  cannot replace them; only TMPDIR and HOME come after.
- **Read only, as turbo 2.11.13 says it.** `turbo run --help` of the pinned turbo: `--cache` takes comma-separated
  `local`/`remote` with `r`, `w` or `rw`; `--no-cache` is "Equivalent to `--cache=local:r,remote:r`", that is, read
  and save nothing. The hook sets the same through the variable `TURBO_CACHE`, as it already set `local:rw`, so no
  step's arguments change and the runner's own (`--summarize`, `--continue`, `--concurrency`) stay as they were. The
  remote cache is not opened: the clone has no `.env`, so the runner resolves no token, as before.
- **CI is untouched.** No workflow runs `ci pre-push` or `ci preflight`; CI's jobs set their own cache through
  `ci shared-cache`. The hook's steps still run with `CI=true`, which is a pass-through variable and in no hash.
- **The laws that are never cached** (`cache: false` in a `turbo.json`) run every time: a read-only cache replays only
  what turbo would replay from any cache.

## What the receipt says

Every step that ran turbo now ends on a line of its own, counted from the run summaries that appeared in the clone's
`.turbo/runs` while it ran (the counts the recorder already read, now read whether or not the push is recorded):

    REPLAYED CI root laws: 40 of 87 tasks from the shared cache <folder>, which the hook reads and never writes.

and the push, before its PASS line, sums them:

    REPLAYED 210 of 680 tasks in this push from the shared cache <folder>, which the hook reads and never writes.

(the numbers are the test's, not a measurement). A step that starts no turbo prints no REPLAYED line. The PASS line
is still the last, unchanged. `ci pre-push` and `ci preflight` say so in their help, and `docs/commands.md` was
written again from it.

## What was measured, and how

- **Do the steps share tasks, which a read-only cache would no longer replay between them?** Dry runs of the three
  package steps' task lists (`turbo run check lint test build` with each step's filters, `--dry=json`): the only tasks
  in two steps are the `transit` tasks of the shared packages and `@beep/repo-cli#patches:installed`. `transit` has
  no script anywhere (`turbo.json`), so running it again costs nothing; `patches:installed` is never cached. A
  read-only cache loses no replay inside a push.
- **Does a step's environment give the same hashes as `bun run check`, so the shared cache can replay at all?**
  `turbo run check lint test --filter=@beep/identity --dry=json` twice in this worktree: once in the shell, once with
  a step's environment (`env -i`, a home of its own, `CI=true`, `TURBO_CACHE=local:r`, the shell's
  `TURBO_CACHE_DIR`). The 16 task hashes were identical, and the shared cache answered HIT for
  `@beep/identity#lint`, `#test`, `#encoded:write` and `#examples:write` (the type check, edited on other branches
  since, was a MISS). The hash does not hold the checkout's path: the same entries serve every worktree.
- **The hash experiment of the constraints** is not needed: no task's inputs were narrowed and no task was made
  cacheable.

## Checks on the first implementation

`test/PrePushPlan.test.ts`: a step's environment names the shared folder with `local:r`, and the step's process sees
exactly that (the shell's `TURBO_CACHE_DIR=/shared` reaches it read only); without one it sees `local:rw` and no
folder; a relative or empty folder is no shared folder; the REPLAYED lines' words; and `checkGreenSteps` over three
stand-in steps, two writing run summaries and one not, answers the summed counts (9 tasks, 3 replayed) and prints one
REPLAYED line per summarising step. `CheckRecorder.test.ts` and `PrePushLeases.test.ts` pass unchanged. Run one file
at a time on the workstation: 17, 18 and 23 tests passed; the CLI's `tsrs -p tsconfig.test.json` passed.

## Before the hosted acceptance run

- **The acceptance line on the host**, which needs a real push: the shared folder's newest file before and after one
  hooked push or `ci preflight`, and the receipt's REPLAYED line. Not run: the workstation's baseline forbade a full
  hook run in this lane.
- **That `local:r` writes nothing**, beyond turbo's own help. A dry run writes nothing either way; only the host run
  above shows it.
- How many tasks a push replays now. The audit's reading of the nine pushes (193 to 230 of about 585 cacheable) is
  the estimate; step 13 measures it.

## Hosted replay and restore manifests

On head `e2a7b6666` and base `451752d84`, the hosted preflight passed in 51 minutes 27 seconds. It replayed both seeded package lint tasks, two of 440 tasks overall. The before and after manifests contained the same six paths and sizes. Both hit entries’ `-manifest.json` files had newer modification times, so the no-write check failed. [Run and evidence](https://github.com/beep-effect/inventory-import/actions/runs/47509227755).

Turbo 2.11.13 replaces the restore manifest when it extracts a local archive. The hook now gives each checkout a cache directory in the lease with links to the shared archives and their duration metadata. Turbo creates the restore manifests there. A focused regression test checks the archive and metadata are readable and that writing a restore manifest leaves the original intact. The full hosted check still requires a real replay, a successful preflight and an unchanged shared cache.

On the landed #1196 revision `373e38c7d` against its first parent `faddb6513`, the names, sizes, modification times and SHA-256 digests of all shared files matched before and after preflight. The documentation step replayed 0 of 144 tasks and the root laws replayed 0 of 46. The hook stopped in the root laws after 14 minutes 51 seconds, before the two seeded package lint tasks ran. A complete push with a positive replay and matching manifests is still required. [Landed-head preflight and both manifests](https://github.com/beep-effect/inventory-import/actions/runs/47521554110)

## The rerun on a green main

On the worker (Node 22.23.4, bun 1.4.4), at `37d0671f1`, the newest main with a passing CI run when the rerun started.
`bun run check` seeded a fresh shared folder (`TURBO_CACHE_DIR`): 430 of 433 tasks passed and were cached. The three
that failed are test tasks (agent-record, repo-cli, catalog-web) that missed CPU-time budgets under the worker's load
or tripped on its mise cache; hosted CI passed that commit.

Main moved 270 commits during the seed, so `ci preflight HEAD` was run again with `--remote` pointed at a bare copy
whose main is `37d0671f1` (base and head `37d0671f1`). Its receipt:

- `REPLAYED CI documentation laws: 94 of 144 tasks from the shared cache …, which the hook reads and never writes.`
  The step passed.
- `REPLAYED CI root laws: 29 of 52 tasks …`. The step passed.
- `REPLAYED CI packages (CLI and catalog domain): 9 of 11 tasks …`. The step failed in `@beep/repo-cli#test`, the
  task that failed in the seed too and so was never cached: a 7.31 s timing test against 7 s, the docs model's start
  at 998 ms of CPU against 840 ms, a mise warning in captured output, and two process-supervisor tests. The first
  three are the worker's load; the last two are likely the same, not shown.

The failed step stopped the push, so no whole-push line printed. The folder's listing (1095 files, 4,608,373 bytes,
newest `e2765271d9fce664.tar.zst` at 02:21:43Z, listing sha256 `d34bd9b1…`) was the same before both preflights,
after the unpinned one and after the pinned one: the hook wrote nothing, on a run that replayed 132 tasks. Each step
that ran says in the receipt how many tasks it replayed. Evidence: `~/.cache/beep/proofs/check-footprint/step7-37d0671f1-tbk-green/`
on the worker (`SUMMARY.md`, both preflight logs, the three manifests).

Not shown: a hooked push that passes every step, and its whole-push line; on this worker `@beep/repo-cli#test` fails
under load at this commit.
