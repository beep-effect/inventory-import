---
type: Plan
title: "check-footprint, plan"
description: The steps of the check-footprint goal in order, what each returns and waits on, which are Benjamin's by hand on the host, and where the baseline will be written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; [AUDIT](AUDIT.md) holds the measurements each step rests on.
Status is one of `todo`, `doing`, `done`, `dropped`. A lane writes what it measured in `history/<date>-<lane>.md`
and links it from its status cell.

The order is: know what a check costs, stop what it leaves behind, bound it, then make it shorter. The steps that
bound come before the steps that speed up, because a faster check that many agents run at once still takes the host.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The runner and the hook record each run: start, end, widths, runs beside it, CPU seconds and the peak memory of the process tree, in one file per host; `bun run beep check history` prints it. Then the baseline: ten runs each of a warm `bun run check`, a one-file `check:changed`, a push of a code change and a push of a Markdown file; four checks at once; two pushes at once; one type check, `promises:check` and one test run alone | nothing; turns every estimate in the audit into a number | nothing | done [the closing window](history/2026-12-10-the-closing-window.md#retrospective-baseline-pushes) |
| 2 | The hook cleans up after itself: at its start it removes the clones, base folders and refs whose process is gone; its clones go to a folder on disk and never to a tmpfs; the runner and the hook end turbo's whole process group, with a second signal after a limit; a killed run is shown to leave nothing. A push whose hook passed lands: the connection to the remote is kept alive or made again after the hook. A law in `bun run check` refuses a workflow file whose fingerprint in the hook's plan is stale, so the pull request that edits a workflow fails and not every later push | about 3 GiB of disk a night, the refs, no orphaned turbo, no passed push lost and no hour of refused pushes | step 1 for the kill test | done [the hook cleans up](history/2026-12-05-the-hook-cleans-up.md) |
| 3 | The hook joins the host's budget: its steps write their run where every other run looks, and their widths are ceilings that the sharing divides, with CI's own widths untouched | two pushes at once no longer twelve laws each at once beside every check | nothing | done [the hook joins the budget](history/2026-12-04-the-hook-joins-the-budget.md) |
| 4 | Every way in is bounded: a default worker count for Vitest in `vitest.shared.ts` that `VITEST_MAX_WORKERS` still overrides; the root's `test`, `lint` and `build` through the runner; a thread count from the run's share for `oxlint` and for the type checker where step 1 shows each takes one | a bare `vitest run` from 47 to 63 workers to the budget's four | step 1 for the tools' threads | done [the closing window](history/2026-12-10-the-closing-window.md#step-4-uncached-bun-run-lint) |
| 5 | Memory in the budget: the runner reads available memory and swap before it starts turbo, sizes its widths by what step 1 measured a task holds, and waits, saying so, while memory is under the floor | the bound the incident lacked | [decided](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-may-a-check-wait-for-memory.md); step 1 | done [memory in the budget](history/2026-12-05-memory-in-the-budget.md) |
| 6 | What every task hangs from: for a week of main's merges, count which upstream each moved (`patches:installed`, the CLI's `transit`, `@beep/cli-help`, `@beep/identity`, `@beep/schema`, `bun.lock`) and how many hashes changed; then name the files each dependent task reads of them in place of the whole package, each proved by the hash experiment both ways and held by a test | the largest: replays where today there are none, on the workstation, in the hook and on CI | nothing | done [what every task hangs from](history/2026-12-05-what-every-task-hangs-from.md) |
| 7 | The hook reads the workstation's shared cache and writes nothing to it, and says in its receipt how many tasks it replayed; `docs/publication.md` says so | up to a third of a push's task-seconds today, more after step 6 | [decided](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md) | done [the rerun on a green main](history/2026-12-05-the-hook-reads-the-cache.md#the-rerun-on-a-green-main) |
| 8 | The document chain in fewer processes: the seven `doc-*:check` of a package in one start of the CLI, and a light entry for `docs model` that loads the `docs` group alone; the worktrees' folders out of every law's root-wide inputs, held by `TurboCache.test.ts` | about 250 starts of the CLI on a cold run, and the primary clone's two cached laws replay | nothing | done [the closing window](history/2026-12-10-the-closing-window.md#step-8-primary-clone-cache-replay) |
| 9 | The two exceptions reopened: `promises:check` cached on the installed manifests as `deprecated:check` is, and the laws that compare with main run in one process over one reading of the tree, each still printing under its own name and never cached | about a minute of every check for the first; 30 to 45 starts and parses of the whole tree for the second | [decided](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-which-uncached-laws-are-reopened.md) | done [the two exceptions](history/2026-12-05-step-9-two-exceptions.md) |
| 10 | The heavy tasks: `@inventory/catalog-host`'s nine slow files to `test:slow`, where its three sibling packages keep theirs (they still run in `check:full`, CI's slow job and the hook); the src-only type check as the decision says; the app's `build` checked once | nine workerd starts out of every `bun run check`; up to 28 of 76 type-check programs | [Benjamin](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-the-src-only-type-check.md) for the type check | done [the heavy tasks](history/2026-12-05-the-heavy-tasks.md) |
| 11 | CI: the merge queue builds as many groups at once as the decision says; a group run that the queue has replaced is cancelled, once a rebuild has been watched to show the old group is gone; ten runs after, beside the audit's table | the wait for a runner back to seconds; about 200 runner-minutes an hour of replaced groups | [five concurrent builds](../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-build-five-merge-groups-at-once.md) | done [the runner wait, resampled](history/2026-12-05-merge-queue.md#the-runner-wait-resampled) |
| 12 | Commands that list, and remove on request: dev stacks with the worktree and process that own them; worktrees that are merged, clean and unused; turbo's run records older than a week | the forgotten sidecar found before it holds 4.7 GiB of swap | nothing | done [the leftovers commands](history/2026-12-05-the-leftovers-commands.md) |
| 14 | Apply the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) to step 11. Once Benjamin decides merge-group concurrency, the step owner deploys the GitHub stack and collects the planned hosted evidence. | Step 11's deployment approval is released | Step 11's open architecture decision | done |
| 15 | The document model's fingerprint the same for the same tree: find why `doc-inputs` writes a different `.data/docs/model.sha256` in the hook's clone than in a worktree of the same commit, and make it hash only what decides the model; shown by the hook's documentation step replaying its `docs:model` tasks from a cache seeded in a worktree | 85 of the documentation step's 144 tasks replayed on a push | [decided](../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-the-document-fingerprint-is-a-step-of-this-goal.md) | done [replayed in the hook](history/2026-12-05-the-document-fingerprint.md#replayed-in-the-hook) |
| 16 | The one-process laws off the critical path: `@beep/repo-cli:ledger-laws:check` runs its 46 laws side by side within the run's width, each still printing under its own name, so a warm check no longer waits 185 s on laws taken one after another | a warm check from 198.5 s toward its 45.4 s target, and a one-file check from 261.6 s | [decided](../../explorations/ideal-architecture/decisions/2026-12-09-check-footprint-the-warm-check-gets-a-step-for-the-one-process-laws.md) | done [the closing window](history/2026-12-10-the-closing-window.md#warm-check-and-one-file-checkchanged) |
| 13 | Measure again: the baseline's runs repeated, beside it; `docs/standards/engineering.md` says what a workstation check carries and what bounds it; the closing note | the acceptance boxes | the rest | done [the closing window](history/2026-12-10-the-closing-window.md) |

Steps 1 to 9 and 12 wait on nothing of Benjamin's: the decisions of steps 5, 7 and 9 are answered. Step 10's type
check has its own decision. Step 11 continues with hosted observations at five concurrent builds. Steps 2, 3, 6 and 8 touch different files and can go side
by side once step 1's recorder is merged; step 7 changes the same files as steps 2 and 3 and follows them.

## On the host

Benjamin's, by hand or through the operations record, and outside this repository. Nothing in the table waits on
them; the incident does.

| What | Why | State |
| --- | --- | --- |
| Delete the four checkouts of this repository on `/tmp` (`beep-proof-*`, `catalog-doc-recheck.*`, `doc-standard-10-review.*`, `repin-review.*`) | 32 GiB of swap: they were why the swap was full | done 2026-12-04, with his leave: swap in use 47 to 16 GiB, available memory 62 to 80 GiB; the fixture's 27 logs, patches and its receipt are kept in `~/.cache/beep/proofs/local-ci-parity-20261203` |
| `TMPDIR` on disk for every agent session, not only Claude's | a checkout made on the tmpfs is memory; on disk bun hard-links it | open |
| A memory limit below the machine's on the agents' slice, with a swap limit | today 119 GiB of 125 and no swap limit, so nothing slows before the desktop does | open; the host's own record warns of the limit that stalled another host for hours |
| Trim the shared turbo cache, and whether it stays shared with beep-effect | 26 GiB, 1.24 million files in one folder, never trimmed | open |

## Baseline

Taken on 2026-12-04 under the pinned Node, label `baseline-20261205-node22`;
[the baseline](history/2026-12-05-the-baseline.md) says what each number rests on. Medians, with the range or the
most seen; the load is the host's when the case started.

| Case | Runs | Wall | CPU | Private memory | Host load |
| --- | --- | --- | --- | --- | --- |
| `check:changed`, one file changed | 10 | 2m 36s (2m 34s to 3m 52s) | 1,281 s | 9.4 GiB (most 9.8 GiB) | 3.4 |
| `bun run check`, warm: ten alone, four at once | 14 | 1m 50s (1m 26s to 3m 19s) | 701 s | 6.4 GiB (most 8.1 GiB) | 4.8 alone, 13.7 at once |
| `promises:check` alone | 3 | 56s | 264 s | 5 GiB (most 5.4 GiB) | 7.7 |
| The tooling CLI's type check alone | 3 | 2s | 8.2 s | mostly unseen (most 1.4 GiB) | 8.3 |
| The tooling CLI's tests alone | 3, one failed | 55s | 318 s | 1.8 GiB (most 1.9 GiB) | 10.8 |
| A push of one Markdown file | 3 | 12m 9s (11m 35s to 12m 9s) | 2,542 s | 8.5 GiB (most 9.2 GiB) | 7.9 |
| A push of a code change (retrospective, `a5d62123b`) | 3 | 13m 56s (13m 35s to 14m 56s) | 2,524 s | 8.1 GiB (most 8.7 GiB) | 7.1 |
| Two pushes at once (retrospective, `a5d62123b`) | 2 | 15m 06s (15m 06s to 15m 06s) | 2,614 s | 6.6 GiB (most 7.1 GiB) | 6.2 |

The two push cases above were reconstructed on the pinned pre-change revision `a5d62123b` on 2026-12-10 per the
[December 5 decision](../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-reconstruct-the-missing-push-baseline.md)
([closing window](history/2026-12-10-the-closing-window.md#retrospective-baseline-pushes)).

## Choices made along the way

- 2026-12-04. The audit ran no check. The machine it would have measured was the one under pressure, with other
  agents' checks going, so a number taken then would have been of the load and not of the check. Step 1 measures.
- 2026-12-04. The bounding steps come before the faster ones. The incident was memory and leftovers, not minutes.
- 2026-12-04. Publishing this packet met two of the hook's faults at once: a stale fingerprint on main refused the
  push, and the fix's own push was lost after its hook passed. Both are in the audit and in step 2.
- 2026-12-04. A cache kept between pushes was measured before it was proposed, from the nine clones the hook left:
  it would have replayed nothing in seven of nine pushes, because no hash survives a merge to main ([AUDIT](AUDIT.md),
  "Why almost nothing replays"). So step 6 is the cache step, and step 7 only opens the door.

## Closing note

Closed on 2026-12-10 after the [closing workstation window](history/2026-12-10-the-closing-window.md).

**What changed:** every workstation and CI check run now writes a structured record (`bun run beep check history`);
the pre-push hook cleans up dead clones/refs, keeps its remote connection alive, joins the host width and memory
budgets, and replays from the shared cache without writing to it; all root entry points (`test`, `lint`, `build`) and
bare `vitest run` are bounded; cache inputs were narrowed across the workspace and the document chain was collapsed
into fewer CLI starts with deterministic fingerprints; `promises:check` is cached and `ledger-laws:check` runs on
worker threads in one process; CI merge-queue concurrency was raised to five groups with stale-group cancellation; and
leftover-listing/cleanup commands were added to `bun run beep`.

**Measured before vs after (DankStation):**

- Serial code push: **13m 56s** retrospective (28–33 min in the original audit) → **8m 02s** (-42%).
- Two simultaneous code pushes: **15m 06s** retrospective → **7m 10s** (-53%).
- Document-only push: **12m 09s** → **4m 01s** (-67%).
- Pull-request CI cache replay: **3%** → **49.1%**, median runner wait **10.5 s**.
- Six-way contention (4 checks + 2 pushes at once): all 6 passed with **40.36 GiB** minimum available memory and
  memory PSI ≤ 0.08 ([accepted](../../explorations/ideal-architecture/decisions/2026-12-10-check-footprint-accept-the-contention-result.md)).
- Warm `bun run check`: `ledger-laws:check` dropped from 185.3 s to **37.4 s** and warm CPU from 701 s to **525 s**
  (-25%); wall time settled at **98.7 s** (one-file `check:changed` at **259.9 s**) due to uncached root-wide laws
  outside `LedgerLaw` (`configs:check` 76.4 s, `logging-privacy:check` 24.6 s), accepted as measured with follow-up
  left to a separate goal if wanted
  ([accepted](../../explorations/ideal-architecture/decisions/2026-12-10-check-footprint-accept-the-measured-warm-and-changed-times.md)).

**What was learned:** narrowing cache inputs and sharing the read-only cache with the hook delivered the largest
real-world wins (cutting pushes in half even under concurrency). Once `ledger-laws:check` moved off the critical path
onto worker threads, uncached whole-tree laws (`configs:check` and newer root laws) became the remaining ceiling on
warm checks — a clean boundary for any future pass.
