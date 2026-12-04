---
type: Research
title: "check-footprint, the audit"
description: What the checks cost on the workstation and on CI on 2026-12-04, in minutes, memory, processes and repeated work, read from the host's pressure record, turbo's run records, the pre-push hook's leftovers and GitHub Actions, with what a second reader corrected.
---

# The audit

Read on 2026-12-04 at `71f25c81d`. Nine readers each took one part: the operations record of the hosts, turbo's
configuration, the check runner, the pre-push hook, the heavy tasks, GitHub Actions, beep-effect, the live
workstation, and the earlier goals. Three more then tried to refute the 73 findings rated high or medium by opening
what each cited: 23 held as written, 49 held in part and are written here as corrected, one could not be checked.
Fifteen rated low were not re-read.

No check, test, build or turbo run was started for this audit: the machine under audit was the one it ran on.
Every number is marked by where it comes from. **Measured** is a number read from a file a run left behind, from the
kernel, or from GitHub. **Read** is what the code or a document says. **Inferred** is reasoning, and is said so.
Nothing here is a peak memory of a check: none was ever recorded ("Never measured").

The host is DankStation: 64 logical CPUs, 125 GiB of memory, 48 GiB of zram swap, `/tmp` a 63 GiB tmpfs. The
operations record is the `dankstation-ops` repository, named here by file and never linked.

## What happened on the workstation

Measured from the host's pressure recorder (`safe-pressure.jsonl`, a sample every 30 s):

| Hours (UTC) | CPU pressure, some avg60 | Least memory available | Swap free |
| --- | --- | --- | --- |
| 2026-12-02 08:00 to 12-03 03:00 | 0 to 2.5% | 74 to 87 GiB | 32 to 34 GiB |
| 2026-12-03 06:00 to 22:00 | 22 to 37% each hour, peaks of 29 to 51% over ten seconds | 23 to 46 GiB | from 32 down to 4 GiB |
| 2026-12-03 23:00 to 12-04 07:00 | up to 45% | 8.7 GiB in the 00:00 hour | under 1 GiB in 9 to 119 of each hour's 119 samples |

The host was idle the day before, and under pressure for about 26 hours from the first working hour after a reboot.
`earlyoom` kills at 7.5 GiB available once swap is under 5% free, and prefers `bun` and `node`: the least reading
was 1.2 GiB above it. It killed nothing.

What the records tie to this repository:

- **Swap was full of files, not of running checks.** `/tmp` held 33 to 39 GiB while resident shared memory was
  1.5 to 1.7 GiB, so about 31 GiB of tmpfs pages sat in zram. 26 GiB of it is one folder, `/tmp/beep-proof-*`,
  made by hand on 2026-12-03 as the proof fixture of [local-ci-parity](../local-ci-parity/SPEC.md): ten or more
  whole checkouts, 11 with a `node_modules` of 2.6 GiB each, copied and not hard-linked because bun's cache is on
  another filesystem. Three review clones of this repository add 6.2 GiB. The host's hourly reaper passes over
  them: they hold commits that were never pushed. The first reader called these the hook's own clones; they are
  not. The hook's clones go to `TMPDIR`, which is on disk for every session read.
- **The agents' slice held 38 to 41 GiB of swap, and its live processes 4.7 GiB of it.** The rest is charged to
  cgroups that no longer exist (18 dying). It was the tmpfs files above: with Benjamin's leave the four folders
  were deleted on 2026-12-04 (the fixture's logs kept on disk), and swap in use fell from 47 to 16 GiB and
  available memory rose from 62 to 80 GiB within seconds.
- **Checks ran in many worktrees at once.** 263 worktrees are registered, 235 with a `node_modules`. Turbo left 705
  run records in 161 of them between 2026-11-29 and 2026-12-04. On 2026-12-04 at 01:45 CST one terminal's
  inventory-import work used 9.7 CPUs and the agents' slice 5.6, with Vitest, turbo and workerd alive.
- **One forgotten dev stack held 4.7 GiB of swap**: an Alchemy sidecar of one worktree with its Node and workerd
  children, started for a preview and never stopped (incident `inc-t3-zram-occupancy-20261204`).

What was already done, on 2026-12-03, covers CPU only: a CPU quota on the agents' slice, `TURBO_CONCURRENCY=4` and
`VITEST_MAX_WORKERS=4` from the host's budget, the runner taking its widths from that budget (#856), and check runs
at once sharing them (#892). The host's own procedure says what that leaves out: it "does not limit memory, does not
admit or queue runs".

## A push takes half an hour and replays nothing

**Read.** `git push` runs the pre-push hook (`lefthook.yml`, `ci pre-push`): it fetches main, clones the repository
into a temporary folder, builds the merge of the pushed head with main, installs there, and runs one step after
another: the documentation laws, the root laws, the packages, the catalog's web tests, the slow tests in two halves,
prove, verify, the fold, and the rest. Every step is given a stripped environment (`PrePushProcess.task.ts`): the
shell's `TURBO_CACHE_DIR`, `TURBO_CONCURRENCY` and `VITEST_MAX_WORKERS` do not reach it, and its turbo cache is a
folder inside the clone that is deleted with it. [docs/publication.md](../../docs/publication.md) says this is
meant: "Local Turbo replays are scoped to that run."

**Measured**, from the run records in nine clones that pushes of 2026-12-03 left behind:

| | |
| --- | --- |
| A whole push | 1,675 to 1,968 s of wall time; one receipt read 2,134 s |
| Tasks in a whole push | 665 to 692, of which 565 to 589 can be cached |
| Replayed | 0 in every run of every clone |
| The documentation laws | 372 to 381 tasks, 146 to 257 s |
| The root laws | 87 tasks, about 60 s, started ten and two at once |
| The packages | 3 min 39 s, 2 min 57 s and 3 min 00 s for the three parts |
| The slow tests | 4 min 01 s and 4 min 48 s |
| Clone, fetch, install and the ten profiles | about 12 s; the install 2.3 s |

A push that changes one Markdown file is profiled as documents and still runs both law shards and
`turbo run check lint test prove` over all 42 packages (**read**, `PrePushPlan.task.ts`, `CheckProfile.schema.ts`);
its time was not measured. A second push of the same branch ran the documentation laws again with "0 cached, 372
total" in 3 min 06 s.

The same work runs up to three times: `bun run check:changed` before the commit, the hook before the push, CI after
it.

**The hook is outside the host's budget.** Each step runs with `HOME` set to a folder in the clone, so the runner
reads no budget file and writes its run where no other run looks (`PrePushPlan.task.ts`, `HostBudget.service.ts`).
Every step names its own width (ten and two for the root laws, two for the rest), which the runner takes as given
and never divides. Two pushes at once are two full pushes.

**It leaves its clones behind when it is killed.** Nine of ten clones seen were abandoned, with nine empty base
folders and nine refs under `refs/beep/pre-push/`. Each clone holds about 0.37 GiB of its own on disk (its
`node_modules` is hard-linked): about 3.2 GiB. A push that outlives the shell that started it is killed with its
work, and nothing of it is kept.

**A push whose hook passes can still be lost.** Measured on 2026-12-04, publishing the fix below: the hook passed
all 11 steps in 25 min 48 s with nothing replayed, and `git push` then exited 141 with no ref on the remote. The SSH
session to GitHub had gone idle while the hook ran. Another session lost a push of 35 minutes the same way that
morning. The 26 minutes of work were not kept: the commit went up with `--no-verify`, by Benjamin's leave.

**A workflow edited without its fingerprint stops every push.** The hook holds a fingerprint of each workflow file
and refuses to run when one differs (`PrePushPlan.task.ts`). #1043 changed `ci.yml` and not the fingerprint; no
check in the pull request or in CI compares the two, so it merged, and for about an hour every push from every
branch was refused in three seconds, this packet's among them (#1064 mends it).

## Why almost nothing replays

**Measured**, from the same nine clones, in the order the pushes happened. For each push: how many of its cacheable
tasks an earlier push had already run with the same hash (what a cache kept between pushes would replay), and how
many are in the workstation's shared cache today (what reading that cache would replay; today's state, so an upper
reading for the early pushes and a lower one for none).

| Push | Tasks that can be cached | Task-seconds | Same hash as an earlier push | In the shared cache |
| --- | ---: | ---: | --- | --- |
| 1 | 585 | 2,780 | first | 193 tasks, 593 s |
| 2 | 565 | 1,478 | 0 | 213 tasks, 725 s |
| 3 | 589 | 2,904 | 0 | 221 tasks, 1,030 s |
| 4 | 589 | 2,930 | 0 | 230 tasks, 814 s |
| 5 | 573 | 2,817 | 51 tasks, 18 s | 126 tasks, 65 s |
| 6 (cut short) | 367 | 1,064 | 0 | 15 tasks, 162 s |
| 7 (cut short) | 332 | 422 | 0 | 0 |
| 8 | 576 | 2,986 | 187 tasks, 717 s | 116 tasks, 48 s |
| 9 (cut short) | 358 | 933 | 0 | 10 tasks, 51 s |

Task-seconds add up tasks that ran side by side, so they are more than wall time.

Between one push and the next, four of five pairs had **no task hash in common** out of 663 to 689 tasks both ran,
though 48 to 458 of those tasks read exactly the same files. The pushes were of different branches on different
mains, and a few tasks sit above nearly every other:

| Task | Tasks that depend on it directly | What changes its hash |
| --- | ---: | --- |
| `@beep/repo-cli#patches:installed` (never cached) | 171 | the root `package.json`, the CLI's `package.json` and `turbo.json`, the CLI's installed dependencies |
| `@beep/cli-help#transit`, `@beep/identity#transit`, `@beep/schema#transit` | 88 each | any source file of that package |
| `@beep/repo-cli#transit` | 55 | any source file of the CLI |

So an edit to a law, to the CLI's `turbo.json` (which holds 88 laws), to `bun.lock` or to `@beep/identity` gives a
new hash to every package's check, lint and tests. [ci-cache](../ci-cache/PLAN.md) found this and left it ("Found
and left"); [ci-speed](../ci-speed/PLAN.md) judged a CLI edit's cost "seconds", on CI and before the laws were 88.
Which of main's merges move which upstream was not counted: that is the plan's step 6.

The same shows everywhere a cache is read:

- **Measured.** On the workstation, the 705 run records hold 54,723 replays and 107,219 misses: a third replays.
  `turbo run check lint ...` ran 612 times with a median of 321 s of wall time and a longest of 2,897 s, replaying
  85 of 246 tasks on average.
- **Measured.** On CI, 11 pull-request and merge-queue runs replayed 226 of about 7,000 tasks, 3%, and 8 of the 11
  replayed nothing. Only a push to main writes the shared cache, 25 to 35 minutes after the merge.

## The floor every check pays

**Measured**, by a dry run of `bun run check`'s graph: 795 tasks, 667 with a command (455 of the CLI's document
commands, 89 laws, 42 type checks, 42 test runs, 39 lints). 101 of them are never cached and run on every check and
every `check:changed`, whatever changed:

- **58 laws.** 46 carry "Its ledger is compared with main's, and main is no file turbo can hash". Each is a fresh
  `bun` that starts the CLI (0.25 s of CPU, about 70 MiB), lists the tree and parses every code file again; 31 of
  them read the whole tree. On the workstation the laws took 314 s of CPU one after another, most 3 to 5 s each
  ([ci-speed](../ci-speed/PLAN.md)).
- **`promises:check`**, the longest law: never cached because the checker reads the installed packages' types.
  It missed in all 430 runs recorded, median 62 s. `deprecated:check` reads the same types and is cached, by naming
  the installed manifests as inputs.
- **41 `doc-inputs`** and two workspace tasks. Each `doc-inputs` builds a TypeScript program per tsconfig of its
  package to hash every file the compiler follows. It cannot simply be cached on the package's own files: it exists
  to catch a sibling package's source changing (the first reader proposed that; the second refuted it).

**Measured**, once, while this packet was written: `bun run check:changed` on a branch that adds eight Markdown
files, in a worktree made that hour, ran 459 tasks, replayed none and took 3 min 50 s, with other agents' work on
the host.

Each package's document chain is nine processes of the CLI (`doc-inputs`, `docs:model`, seven `doc-*:check`), about
370 on a cold run. The `docs` group loads the whole command tree with every service: 0.51 s of CPU a start against
0.25 s for a law.

In the primary clone, 14 laws whose inputs start at the root also hash 86,171 files of the worktrees under
`.claude/worktrees/`, so the two of them that are cached never replay there (the count is the first reader's and was
not re-read).

The tasks that cost most on a miss, summed over the five days of records: `@beep/repo-cli#test` 63,762 s (258 runs,
median 216 s, longest 1,616 s), `@inventory/catalog-web#test` 37,263 s (median 161 s), `promises:check` 27,646 s,
`@inventory/catalog-domain#test` 24,278 s, `dual:check` 16,947 s.

## Nothing bounds memory

- **Read.** The host's budget counts CPUs. Its memory term is one CPU per 1.5 GiB of **total** memory past 4 GiB,
  which gives 80 on this host against a ceiling of 16, so it never binds. No reading of available memory or swap is
  taken anywhere (`HostBudget.service.ts`, `HostBudget.schema.ts`).
- **Measured.** The agents' slice has `memory.high` at 119 GiB of the machine's 125 and no swap limit; nothing else
  in the user's session has a limit at all. Its recorded peak is 84 GiB.
- **Read.** Runs at once share widths, and a width has a floor of two tasks with one worker each. Nothing limits
  how many runs go. A run already going keeps the widths it started with, and `check laws` counts itself as two
  runs.
- **Read.** No thread count is given to any tool. `oxlint`, the type checker (`tsrs`) and the type-aware lint each
  size themselves to the machine, inside each of turbo's four slots.
- **Read.** Outside the runner nothing is bounded: the root's `bun run test`, `lint` and `build` call turbo
  directly, and a bare `vitest run` starts one worker per CPU less one (47 in an agent's cpuset, 63 on the host)
  wherever `VITEST_MAX_WORKERS` is absent. Sessions started before 2026-12-03 do not have it.
- **Read.** The runner starts turbo as the leader of its own process group, sends it one signal when the run ends,
  and waits without a limit. That a killed runner leaves turbo going and uncounted is inferred; none was seen.

On 2026-12-03 Benjamin chose how runs at once share a host's CPUs: "Split the pool", nothing waits; queueing the
runs was turned down (`standards/decisions.md` in the operations record). Seven findings proposed a queue anyway.
For CPU that is decided. Whether a run may wait when **memory** is short was never asked: it is open, his, and the
plan's step 5.

## The heavy tasks

- **Read.** Each of 40 packages type-checks two programs, `tsconfig.json` and `tsconfig.test.json`: 76 programs,
  none incremental. In 28 packages the two have identical options and the first is wholly inside the second.
  **Measured**: building one such program, before checking it, loads about 2,900 files and peaks at 0.5 GiB.
  Each program also checks the source of every workspace package it imports: 3,349 files loaded 12,214 times.
- **Read.** The app's `build` runs `tsc -b`, a second compiler over what `check` already checked with `tsrs`. It
  is also the only `tsc` a check starts. The 3.4 GiB `tsc` seen on the host could not be tied to a check: the
  editors' language servers carry the same process name.
- **Read.** `@inventory/catalog-host#test` runs `vitest run` with no project, so its nine `*.slow.test.ts` files,
  each starting workerd and a fresh database, run in `bun run check`. Its three sibling host packages keep theirs in
  `test:slow`.
- **Read.** Vitest runs with its defaults everywhere: forked processes, a fresh module graph for each of 718 fast
  test files. No leak was found by reading: every workerd, Miniflare and DuckDB a test starts is released.

## CI

**Measured** over the last 20 completed pull-request runs and a 10-hour sample of 300 runs:

| | |
| --- | --- |
| A pull-request run | 13 jobs and 2 that wait; a median of 58.9 runner-minutes |
| A merge-queue group | 67.5 runner-minutes, every job, no change profile |
| A push to main | 65.7 runner-minutes, forced, on a commit its merge group already passed (7 of 7) |
| Setup in each job | 23 to 27 s, about a tenth of a run |
| Cancelled by a newer push | 60 of 177 pull-request runs, after a median of 40.8 runner-minutes |

The merge queue started on 2026-12-04 at 05:54 UTC and builds five groups at once. In its first two and a half
hours it made 74 group runs for 21 pull requests, about 4,300 of 8,000 runner-minutes. Jobs reached the plan's 60 at
once, and a job's wait for a runner went from seconds to a median of 46 to 394 s: a run of seven to ten minutes took
15 to 25. For 25 of 43 pairs of group runs of one pull request, the earlier was still going when the next was made.

What a change here would touch is decided already: only main's push and the workstation write the cache, and main's
push forces the check's tasks ([ci-speed](../ci-speed/SPEC.md), Non-goals and Constraints). How many groups the
queue builds at once was never decided; it is a setting of the GitHub stack, which Benjamin deploys.

## What is left behind

| | Measured |
| --- | --- |
| Checkouts on `/tmp` | 32 GiB in four folders of this repository, held in swap |
| The hook's dead clones | 9, about 3.2 GiB, with 9 refs |
| Worktrees | 263, 235 with `node_modules`; about 110 MiB in each is not shared (the binaries `prepare` patches), about 25 GiB |
| The shared turbo cache | 26 GiB, 1.24 million files in one folder, never trimmed, shared with beep-effect (whose build artifacts are 12.4 GiB of it) |
| Turbo's run records | written on every run; 9.3 GiB across the worktrees by the first reader's count, not re-read |
| Dev stacks | none alive when read; one held 4.7 GiB of swap the night before |
| `/home` | 96% used |

## What beep-effect does that this repository does not

| beep-effect | Here |
| --- | --- |
| A host-wide queue sized from live available memory, with a floor of 15 GiB | none; runs narrow, never wait |
| Every local quality command goes through the budgeted runner | `bun run check` and `check:changed` do; `bun run test`, `lint`, `build` and the hook do not |
| A default worker count for Vitest in its shared config, and a thread count for oxlint | neither |
| A reaper for leftover worktrees and tmpfs folders | none |
| The pre-push hook checks the Bun version; CI is the proof | the hook runs the pull request's checks, by [Benjamin's decision of 2026-12-03](../../explorations/ideal-architecture/decisions/2026-12-03-local-checks-before-pr-publication.md) |

The host's budget and the sharing of widths are already here (#856, #892).

## Never measured

Each is a number the plan's first step takes before anything is changed.

- The peak memory of any check: of `bun run check`, of `check:changed`, of a push, of one type check, of
  `promises:check`, of a test run at four workers.
- The wall time of a warm `bun run check` on an idle host, where only the 101 uncached tasks run.
- What four checks at once, or two pushes at once, hold together.
- The time of a push that changes one Markdown file.
- How many threads `tsrs`, the type-aware lint and `oxlint` start, and whether each takes a limit.
- Whether a killed runner leaves turbo, Vitest or workerd alive.
- How often a push repeats a merge that already passed.
- Which upstream each of main's merges moves, and so how much narrowing the upstreams would replay.

## Looked at and set aside

- **Make the hook a version check, as beep-effect's is.** It reverses the publication decision of 2026-12-03. Not
  proposed.
- **Queue check runs for CPU.** Turned down on 2026-12-03. Only memory is asked.
- **Cache the 46 ledger laws by hashing the base they compare with.** Sound in principle, and ruled out twice:
  [ci-speed](../ci-speed/SPEC.md)'s non-goal "no caching of the laws that read git" and
  [the cache exceptions](../../explorations/ideal-architecture/decisions/2026-12-03-preserve-the-existing-cache-exceptions.md).
  The plan asks about the process they run in, not their cache.
- **Cache `doc-inputs` on the package's own files.** Refuted: it would miss a sibling package's source.
- **Run the document laws only when a document changed.** [change-classification](../change-classification/SPEC.md)
  refuses a subset of the root laws.
- **Skip CI on a draft pull request.** A third of runs are cancelled, but a draft is how a pull request is
  published against a red main with its evidence, and `beep pr ready` needs a green run.
- **Write the cache from the merge group and drop main's forced run.** Every group would run forced, the ones the
  queue throws away too. It reverses two of ci-speed's settings. Not proposed until the queue's width is settled.
- **One build with project references and declarations.** `tsconfig.base.json` says why not: nothing here emits.
  It is the largest change to type checking and an architecture decision of its own; the plan takes the smaller
  ones first.
- **Run the hook's steps side by side.** It would raise what the host carries, which is what this goal lowers.
- **Narrow the inputs of the four slowest test tasks.** The first reader guessed at the cause. Step 6 measures it.

## What is Benjamin's

Answered on 2026-12-04, each linked from [SPEC](SPEC.md), "Decisions": a check waits only when memory is short,
the hook reads the shared cache and writes nothing, and `promises:check` and the process the ledger laws run in are
reopened. Open, each a file under the exploration's `decisions/`: the src-only type check and how many merge groups
build at once.

On the host, by hand and outside this repository: a memory limit on the agents' slice, `TMPDIR` on disk for every
session, and trimming the shared turbo cache. [PLAN](PLAN.md), "On the host", lists them with the checkouts on
`/tmp`, which are deleted.
