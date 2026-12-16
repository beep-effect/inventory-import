---
type: Decision
title: "A bare Vitest run starts four workers, and the budget file is not read for it"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Always 4, no file read"
  - "Read the file in a Vite plugin hook"
  - "node:fs, with the ban off in that file"
recommended: "Always 4, no file read"
answer: "Always 4, no file read"
decides: goals/check-footprint#4
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-how-many-workers-a-bare-vitest-starts"
---

I chose that a `vitest run` nothing else bounds starts 4 workers, capped at the CPU count less one, and that the
host budget file is not read for it. The agent recommended the same. `VITEST_MAX_WORKERS` and `--maxWorkers` still
override it, and GitHub's runner is left as it is.

Earlier the same day I had answered "Budget file, else 4". Built that way, the shared Vitest config had to read a
file as it loads, and hosted CI refused it: the read needs an `await` at the top of `vitest.shared.ts`, which the
promise law allows nowhere, and the only synchronous read is `node:fs`, which the Effect diagnostics refuse.

The budget file's `vitest_max_workers` is 4 today, so a bare run on my workstation starts the same 4 workers either
way. What I give up: a later change to that number in the file does not reach a bare run. `VITEST_MAX_WORKERS=<n>`
gives one run another count.

Turned down: a Vite plugin hook that reads the file as an Effect run as a Promise, which puts `vitest.shared.ts`
among the promise law's entry points, adds a `plugins` line to all 44 workspace Vitest configs, and cannot be seen
working while local checks are off; and a synchronous read through `node:fs` under an exception to the diagnostics,
the like of which I turned down for `vite.config.ts` on 2026-11-29.
