---
type: History
title: "Step 12: the leftovers commands"
description: What `bun run beep leftovers` lists and what it removes on request, the row every kind of leftover is written in, how a dev stack, a merged worktree and an old run record are found and judged, what was run on the host and what was not, and what is left for Benjamin.
date: 2026-12-05
---

# Step 12, the leftovers commands

Before this step nothing listed what the repository's commands leave on the host. A dev stack started for a preview
and never stopped held 4.7 GiB of swap on 2026-12-03 ([AUDIT](../AUDIT.md)), and nothing said which worktree it ran
from or whether its `alchemy dev` still lived. Now `bun run beep leftovers` lists three kinds and removes each only on
request:

| Command | Lists | `--remove` takes |
| --- | --- | --- |
| `leftovers list` | all three kinds in one table | nothing: it only lists |
| `leftovers stacks` | each dev stack: its worktree, its first process, every process under it, their resident memory, its age | a stack whose `alchemy dev` is gone and that runs from a worktree of this repository: its process group with SIGTERM, SIGKILL for any process left after 5 s |
| `leftovers worktrees` | each linked worktree whose HEAD is an ancestor of `origin/main` | each worktree named after `--remove`, one by one, only when its row is removable; `git worktree remove` without force; never its branch |
| `leftovers runs` | each worktree's `.turbo/runs` files older than a week | those files, one by one, never the folder |

Listing is the default. Each row says whether removal on request may take it and why, in words; `--json` prints each
row as a JSON line.

## The row

`Leftover.schema.ts` is written first: a kind (`DevStack`, `Worktree`, `RunRecords`), where (a folder), an owner in
words, a size and an age (each none when not read, never a zero), a target (`Processes` with the group and each
process's pid and start time, `Worktree`, or `Files`) and a verdict (`Removable` or `Kept`, each with its reason).
The hook's own leftovers (step 2's `ci leftovers`, another session's) are clones, base folders and refs: they fit as
kinds of their own with a `Files`-like or a new target case, and then sit in the same table. This lane names no
command `ci leftovers` and touches none of the hook's files.

## How each is judged

What the host holds is read once into a `LeftoverSnapshot` (`LeftoverHost.service.ts`: the process table, git, the
file system); `Leftovers.rules.ts` makes the rows from it with no further read, so the tests give it fixtures.

- **A dev stack** is a process that runs `alchemy dev` (Alchemy's entry, `alchemy/bin/alchemy.js` or `cli.js` or the
  `.bin/alchemy` link, followed by `dev`: as `bun run dev`, `bun run beep infra dev` and the app's preview start it),
  or Alchemy's sidecar (`alchemy/lib/Local/Sidecar.js`), with no such process above it. Alchemy starts the sidecar in
  a process group of its own, and the sidecar starts workerd and the dev servers. Its worktree is the deepest
  worktree of this repository holding the first process's working folder, else the folder its Alchemy files are
  installed in. One whose `alchemy dev` still runs is kept: it may be in use. A sidecar whose `alchemy dev` is gone
  is what a dead process of this repository's own command left, so it is removable, unless it runs from no worktree
  of this repository.
- **A merged worktree** is listed when its HEAD is an ancestor of `origin/main`; the main worktree, a bare one and
  one whose folder is gone are not. It is removable only when git has not locked it, no process works in it or names
  a file in it (the command reading the host left out), `git status` names no file in it, and git has written none of
  its HEAD, index or reflog for two hours. `git status` runs with `--no-optional-locks`, after those times are read,
  so a listing never makes a worktree look touched.
- **Run records** older than a week are removable: the runner reads a run's summary back only right after that run.

The two hours are the window Benjamin chose for the hook's old leftovers
([decision](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-hooks-old-unmarked-leftovers.md));
here it guards a worktree made minutes ago for a lane whose agent has not started yet, which is merged and clean by
construction. It is a threshold, so it is handed up below.

The process table gained two reads for this: the folder a process works in (`/proc/<pid>/cwd`) and the host's
uptime (`/proc/uptime`), for a process's age.

## What was run on this host, 2026-12-05

No check, test, type-check or lint ran here (the baseline is being measured). The commands themselves were run,
niced, as listings; nothing was removed:

- `leftovers stacks`: no dev stack was alive, as the audit found the night after the incident.
- `leftovers runs`: none. The oldest run record of any worktree was written on 2026-11-29, under a week before.
- `leftovers worktrees`: 125 worktrees in 1.75 s; 54 merged into `origin/main`, 5 removable on request. One of the
  five was checked by hand: `git status --porcelain` printed nothing, and `git merge-base --is-ancestor` its HEAD
  `origin/main` passed. The 49 kept said why: files changed or untracked (most), a process working in it, or git
  having written to it within two hours (the lanes made for this session's goal among them).

## What was not verified

- The tests (`test/Leftovers.test.ts`, the two new cases of `test/ProcessTable.test.ts`) and the type-check run on
  CI only.
- No dev stack was ended for real: none was orphaned on the host. Ending one needs a stack started with `bun run dev`,
  its `alchemy dev` killed, then `bun run beep leftovers stacks --remove`; the fixture test holds which processes
  are asked to end.
- A branch merged by squash leaves a HEAD that is no ancestor of `origin/main`, so its worktree is not listed.
- A stack's memory is its processes' resident memory; their swap is not read.

The two-hour quiet window for worktrees is [Benjamin's decision](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-merged-worktrees-quiet-for-two-hours.md).

## Hosted verification, December 5

The hosted CLI suite passed all 14 `Leftovers.test.ts` cases and 39 `PrePushLeases.test.ts` cases. These cover
listing without removal, requiring named worktrees on removal, and preserving resources whose ownership or use
cannot be established. The workstation listings above exercised discovery against 125 real worktrees. The
destructive cases used fixtures. [Hosted CLI test log](https://github.com/beep-effect/inventory-import/actions/runs/47509227755)
