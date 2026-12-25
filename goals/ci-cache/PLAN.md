---
type: Plan
title: "ci-cache, plan"
description: The steps of the ci-cache goal, which are Benjamin's by-hand steps and then reading the runs after them.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. What was built is in ci-speed's
[PLAN](../ci-speed/PLAN.md), "Step 9, the shared cache"; the by-hand steps are there too, under "By hand,
Benjamin's", and are not copied here.

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | The team `inventory` on the Worker (beep-effect#3611) | Benjamin | done |
| 2 | The three tokens (`ci-pr`, `ci-main`, `dankstation`) into 1Password; their references in `packages/infra/env/op.env.local`, the Worker's address in the root's `.env` as `TURBO_CACHE_API` | Benjamin | done |
| 3 | Deploy the GitHub stack, which makes the variables, the secrets and the `turbo-cache-write` environment | Benjamin | done |
| 4 | The workstation's `TURBO_*` lines in its untracked `.env` (optional for the acceptance) | Benjamin | done |
| 5 | Give the `laws` job (ci-speed step 12) the shared cache that `rest` has. It runs the root laws, which `rest` ran before, so without it a documents-only pull request replays nothing there. The step that sets `TURBO_*` is inline shell, and `ci.yml`'s count in the scripts ledger may only fall: it becomes a command (docs/standards/commands-only.md) that every job calls, which lowers the count | agent | done [notes](history/2026-12-03-laws-shared-cache.md) |
| 6 | Read the acceptance from real runs: the 403 `curl` (with his token, which he runs), a documents-only pull request's "N cached", main's push and the next pull request, `test:slow` replayed; then the closing note | agent | done [notes](history/2026-12-03-acceptance-readings.md) |
| 7 | A package's `check`, `test` and `build` replay when its own closure is unchanged: today each waits for `//#encoded:write`, one root task that hashes every code file, so any code change anywhere gives them all a new hash and only `lint`, the proofs and `test:slow` replay (step 6's notes, runs 47064500912 and 47064778550). The way out is Benjamin's to choose | Benjamin, then agent | done [notes](history/2026-12-03-step-7-readings.md) |

## Closing note

Closed 2026-12-03. Benjamin's steps 1 to 4 were done that morning, and the agent's steps merged as #747, #751, #760
(step 6's readings), #793 (step 7) and #817 (step 7's fix, found by reading the runs after #793).

**What changed.** A pull request replays what main's push wrote to the team `inventory` on beep-effect's cache Worker.
A change to one package now runs that package's tasks and replays the rest: #828, a change to the app, replayed 129
of 136 in `rest` (run 47104806144). Before step 7, a change anywhere replayed only the `lint`s, the proofs and the
`test:slow`s outside it, 21 to 29 of 99. A documents-only change replays every law that can be replayed and whose
files it leaves alone, 24 of the 28 on #826 (run 47103556916). The numbers are in
[step 6's notes](history/2026-12-03-acceptance-readings.md) and [step 7's](history/2026-12-03-step-7-readings.md).

**The acceptance, line by line.**

- The [December 22 curl results](history/2026-12-22-team-and-replay.md#team-boundary) show that `ci-pr`
  read the status of `inventory` and received 403 for `beep`. The earlier 403 covered a write to its own team.
- Documents only: #826 replayed 24 of 28 cacheable laws. Four read the changed document.
  The [December 25 readings](history/2026-12-25-documents-and-the-checked-commit.md) cover nine more such pull
  requests, where every law that reads a changed document ran again, and the commit checked on a workstation, which
  replayed. Benjamin [reworded the documents-only half](decisions/2026-12-25-a-documents-only-pull-request-replays-what-reads-no-changed-document.md) to what those
  readings show, which lowers what the goal first asked for. The box is ticked.
- Main's push: holds (47061159701, 47099154406 and 47102823921 each `local:rw,remote:rw`, 0 cached; the pull
  requests after them replay its hashes from `REMOTE`).
- `test:slow`: holds (#735 and #739 replayed three; #828 five of eight).

The [December 21 comparison](history/2026-12-21-workstation-and-plan.md) matched the local check
to #2202. CI replayed all 13 matching cacheable tasks. The four newly computed cacheable tasks
and the proofs were outside that pull request's plan.
[PR #1014](history/2026-12-22-team-and-replay.md#local-and-hosted-results-for-pr-1014)
replayed both proofs, but all twelve cacheable tasks computed locally changed hash on the merge.
[#2349](history/2026-12-22-team-and-replay.md#what-pull-request-2349-replayed) replayed six workstation
writes. Its four domain proofs had already been remote hits on the workstation.

**What was learned.**

- GitHub fixes a run's `vars` when it creates the run. A run created before the variables existed has no cache, even
  if its jobs start after.
- A task's hash holds every dependency's hash. One dependency on a whole package (`@beep/repo-cli#transit`) can undo
  a cache for everything that waits on it; name the files the task reads instead, and hold the list with a test.
- Main's waiting push runs are replaced, so few mains write; with replays that hold across mains, one write is enough
  for the pull requests after it.

**Found and left.** A change to `bun.lock`, to one of the 26 CLI files that write the drift tests, or to
`@beep/identity` or `@beep/schema` re-runs every package's tasks. Each of those decides what every package's tasks
produce. A change to any CLI file re-runs every package's `check`, which runs the CLI's commands.
