---
type: History
title: "Step 9: the two exceptions reopened"
description: promises:check cached on the installed manifests as deprecated:check is, with its hash experiment both ways; the 46 laws that compare with main run in one process over one reading of the tree, never cached; what was built, what was proved without running a check, and what is left to measure.
date: 2026-12-05
---

# Step 9, the two exceptions reopened

Decided in
[which uncached laws are reopened](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-which-uncached-laws-are-reopened.md).
No check, test or law was run on the workstation while this was built: a baseline was being measured, and hosted CI
is the check.

## `promises:check` is cached

Its turbo entry names what `deprecated:check`'s names, beside its own: the lockfile and the manifest of every
installed package in the root's node_modules (`node_modules/*/package.json`, `node_modules/@*/*/package.json`), every
workspace's manifest, every tsconfig and every code file git would commit, its profile and its source; it waits for
`patches:installed`, as every task that reads installed types does.

One thing went wrong first and is worth keeping: the entry's old exclusion `!$TURBO_ROOT$/**/node_modules/**` takes
every installed manifest out again, wherever the line stands, so the first draft hashed 0 of them. Turbo applies a
`!` to every line. The entry now excludes only node_modules' code files and tsconfigs, as `deprecated:check` does,
and hashes 567 manifests. The test holds that no exclusion ends in `node_modules/**`.

The hash experiment, from the worktree's root, with
`bunx turbo run @beep/repo-cli#promises:check --dry=json` (the task's `hash`):

| Probe | Hash |
| --- | --- |
| As committed in the first commit | `ec3a87b1f69b0aa4` |
| The installed `effect` manifest's version changed from 4.2.0 to 4.2.0-probe | `e2f70ab7ebd6b195` |
| The manifest put back | `ec3a87b1f69b0aa4` |
| A line added to `docs/index.md` | `ec3a87b1f69b0aa4` |

The install is hard links into bun's store (114 links on that manifest), so the probe moved the file aside and wrote a
new one in its place, and moved the original back: nothing outside the worktree was written. Held by
`TurboCache.test.ts`: `promises:check` and `deprecated:check` each have no `cache: false`, wait for
`patches:installed`, name the lockfile and both manifest globs, and take nothing out whole.

## The 46 laws that compare with main run in one process

Built in the order the standards give:

- **Schema**, `LedgerLaws.schema.ts`: `LedgerLaw`, the 46 laws by their command's name, and `LawVerdict`, one law's
  outcome (`Passed` or `Failed`) and how long it took.
- **Service**, `ReadOnce.service.ts`: the same `Repo` contract made over the repository and given in its place
  with `Effect.provideServiceEffect` (a layer there was refused by the Effect diagnostics, which keep `Effect.provide`
  of a layer to entry points), in which a file's
  text, whether a path exists, a folder's files and tree, the workspaces and git's listing of the files (`git
  ls-files` with no options) are each read once, behind `effect/Cache`, which also makes two laws asking at once wait
  for one read. Everything else (a ledger read from main, a write, any other tool) goes to the repository as before.
- **Command**, `bun run beep check ledger-laws` (`CheckLedgerLaws.task.ts`), the task `ledger-laws:check` of the
  tooling package, `cache: false`. It runs each law through its own command (`laws <name>`, as the entry runs it), one
  after another, over that repository. Each prints what it prints alone, then `<law>:check passed in 3.1 s` or `<law>:check
  FAILED in 3.1 s`; a law that could not do its work is said as the entry says it. The run ends with one line naming
  every law that failed and exits 1 when any did.

Where they run: `lawTasks` (`CheckLaws.command.ts`) is `rootLaws` with the 46 replaced by `ledger-laws:check`, and
`bun run check` (every tier), `check laws` (CI's root-laws job and the pre-push hook's step that calls it) and
`check:changed` run it. `rootLaws` still lists each of the 46, so `docs/commands.md` keeps a row for each, and each is
still a task and a script of its own: `bun run beep laws dual`, `bun run --cwd packages/tooling/tool/cli dual:check`
and `turbo run @beep/repo-cli#dual:check` work by hand as before. CI's step "The bans' ledgers against the last
passing push" names its laws one by one and is unchanged. No `PrePush*.ts` file changed: the hook runs laws through
`check laws` and `check run`, which read `lawTasks`.

`ledger-laws:check` takes the place of `dual:check` in `longestLaws`, so `check laws` starts it at once in a turbo run
of its own beside `promises:check`.

Held by `TurboCache.test.ts`: the 46 are exactly the tasks whose `turbo.json` entry says "compared with main's" (read
from the file's text), each and `ledger-laws:check` have `cache: false`, each keeps its own script, each is in
`rootLaws`, none is in `lawTasks`, and `ledger-laws:check` is. The dry run shows `ledger-laws:check` with `cache`
false and the command `bun src/bin.main.ts check ledger-laws`.

### What is shared and what is not

Shared: the CLI's start (0.25 s of CPU and about 70 MiB each, 46 times before), git's listing, the existence checks
over the listing, each file's text. Not shared: a file's syntax tree. Each law still parses what it reads; keeping
every tree for 46 laws at once would hold the whole tree's syntax in memory, which is what this goal bounds. The
laws run one after another for the same reason: a process has one thread for the walk, so side by side would only
add their trees together.

What it gives up, as the decision says: turbo's per-law times. A failing law is still named on its own line and in
the run's last line.

## One run's log, in CI

The pull request's run 47462549527, job "The root laws" (145491354862), at `19d2db5`: the first run of
`ledger-laws:check`. It ran from 01:38:31 to 01:45:31, 418 s by turbo's record, beside `promises:check` (343 s) in
`check laws`' first turbo run; the other laws took 208 s in the second. It failed, as it should have: two of its laws
refused comments of this change, and the run named them under their own names and in its last line
("2 of the 46 laws that compare their ledger with main failed: comment-paths:check, provenance:check"). Each law's
line, as it printed them (they add up to 417 s):

```text
assertions:check passed in 58.6 s
atom-builds:check passed in 12.6 s
atom-names:check passed in 3.2 s
block-files:check passed in 15.4 s
cause-string:check passed in 45.0 s
comment-paths:check FAILED in 21.0 s
component-names:check passed in 3.0 s
decision-pointers:check passed in 22.4 s
defaults:check passed in 9.1 s
diagnostics:check passed in 1.3 s
die:check passed in 15.6 s
dual:check passed in 38.9 s
empty-checks:check passed in 8.2 s
event-props:check passed in 1.6 s
fast-refresh:check passed in 0.5 s
fn-return:check passed in 13.2 s
hazards:check passed in 5.7 s
literal-aliases:check passed in 7.9 s
loggers:check passed in 5.7 s
metrics:check passed in 6.2 s
module-folders:check passed in 0.8 s
module-headers:check passed in 5.5 s
native-arrays:check passed in 6.9 s
opaque-structs:check passed in 7.3 s
option-identity:check passed in 6.4 s
or-die:check passed in 5.3 s
pattern-keys:check passed in 0.6 s
props-types:check passed in 0.6 s
provenance:check FAILED in 10.1 s
readonly:check passed in 6.6 s
reporting:check passed in 4.4 s
runs:check passed in 3.8 s
schema-types:check passed in 9.5 s
scopes:check passed in 4.4 s
scripts:check passed in 0.2 s
service-shape:check passed in 5.3 s
span-keys:check passed in 4.4 s
squash:check passed in 4.4 s
swallow:check passed in 4.7 s
test-asserts:check passed in 4.9 s
test-bodies:check passed in 4.8 s
unchecked:check passed in 3.3 s
unions:check passed in 3.2 s
unrun-examples:check passed in 8.3 s
waits:check passed in 5.8 s
words:check passed in 0.8 s
```

Beside it, main's push run 47461361454 (job 145487424136, at `a5d6212`, with `--force`), where the 46 were tasks of
their own: `dual:check` took 203 s in a run of its own beside `promises:check` (343 s); the other 45 ran ten at a time,
1,340 s of task time between them, from the first start to the last end in 256 s.

| | Main, 46 tasks | This pull request, one task |
| --- | --- | --- |
| Task time of the 46 laws | 1,543 s (ten at a time on four cores, so each task's time includes waiting for a core) | 418 s |
| Longest task of the job | `promises:check`, 343 s | `ledger-laws:check`, 418 s |
| The job, start to end | 8 min 31 s | 7 min 36 s |

The trade, then: the 46 laws cost about a quarter of the task time they cost ten at a time (418 s against 1,543 s,
though task time under contention is not CPU time, which turbo's record does not hold), and the job's longest task
is now this one, 75 s longer than `promises:check`, which it was before. Two runs are one sample each, on shared
runners, so this is an observation, not a measurement. The slowest laws in one process were `assertions:check`
(58.6 s, which runs oxlint), `cause-string:check` (45.0 s) and `dual:check` (38.9 s). Splitting the 46 between two
processes would bring the longest task back under `promises:check`; that is a change to measure after the baseline,
not one made here.

## Not verified

Nothing here was run on the workstation: no `check ledger-laws`, no test, no type-check. CI runs the tests, the laws
and the new task. To measure, after the baseline, on an idle host:

```sh
bun run beep check ledger-laws
bun run beep check laws
```

and beside it the 46 tasks as before (`bunx turbo run` with each `@beep/repo-cli#<law>:check` and `--force`), each
recorded by the recorder, for wall time, CPU and peak memory. The one-process run's wall time is expected to be near
the sum of the laws' own times (about 46 × 3 to 5 s, less the shared start and reading): in CI's laws job it now runs
beside `promises:check` rather than ten at a time, which is the trade to watch.

## Replayed on a passing main, in CI

On December 5 a hosted run ran `turbo run @beep/repo-cli#promises:check @beep/repo-cli#ledger-laws:check` three
times on one runner: twice on the passing main `3f0195bb0` (cold, then warm), then on `631ba6f27`, a merge that
changed three source files of `@inventory/catalog-web` and no installed package. All three exited 0.

| Run | `promises:check` | `ledger-laws:check` |
| --- | --- | --- |
| Cold, `3f0195bb0` | MISS, `c92cc92afc7b` | bypass, run; "the 46 laws ... passed, in one process" |
| Warm, same revision | HIT, `c92cc92afc7b`, replayed | bypass, run again; the same line |
| `631ba6f27` | MISS, `f8321dba3005` | not asked |

So the check replays where nothing it reads changed, and the 46 laws ran in one process and were never replayed.
The third run missed because `promises:check` reads the code files themselves; it is not the installed-type case.
That case rests on the hash experiment above: the installed `effect` manifest changed moved the hash, and putting it
back restored it. [Hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47528709236); its task
summaries and logs are kept with the run's artifacts.
