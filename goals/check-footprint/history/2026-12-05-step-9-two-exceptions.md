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
