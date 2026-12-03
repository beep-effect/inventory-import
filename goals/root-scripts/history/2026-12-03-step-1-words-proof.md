---
type: History
title: "Step 1, the proof: turbo caches a law as a task of the tooling package"
description: Benjamin's go-ahead for the goal, what step 1 moved, the runs that show turbo replays a tooling-package law with repository-wide inputs and re-runs it when a file it reads changes, the law names each tier runs before and after, and what differs from the plan.
from: goals/root-scripts
---

# Step 1, 2026-12-03

## The go-ahead

Benjamin said on 2026-12-03, by dialog with the orchestrator (T3 thread `625e45c4`): start the goal now, and its pull
requests merge through the gate when green. That authorization covers this goal's pull requests only.

## What moved

Two laws left the root `turbo.json` for `packages/tooling/tool/cli/turbo.json`, each with a script line in that
package's `package.json` (`bun src/bin.main.ts laws <name>`):

- `words:check`, the law the plan names. It stays `"cache": false`: its ledger is compared with main's, which turbo
  cannot hash, so it is never replayed, before or after.
- `throw:check`, a cached law, added because `words` can never show a replay. Its inputs are the root task's, each
  written from the root (`$TURBO_ROOT$/…`, `!$TURBO_ROOT$/…`), with `src/**` for the law's own source.

`rootLaws()` (`CheckLaws.command.ts`) now returns every root task of `turbo.json` and every task of the tooling
package's `turbo.json` that no package shares (`test` and `test:slow` extend the root's and are not laws), the latter
as `@beep/repo-cli#<name>`. `check run`, `check laws`, `check changed` and the commands page read that one list. The
page's check takes a task's name with `taskNameOf` (`Turbo.schema.ts`), so `words:check` keeps its row. CI's
`laws` job names `@beep/repo-cli#words:check` in place of `//#words:check`. `CreatePackageParity.test.ts` names the two
script lines as differences of the tooling sibling from what `create-package` makes: they are the repository CLI's
alone. Step 2, with 73 more, may name them by a rule instead of one by one.

The root script lines `words:check` and `throw:check` stay: the names leave the root in step 8, in one cut, and a
root script no longer has to back a turbo task to exist.

## The runs

Through `bunx turbo run @beep/repo-cli#throw:check`, on this branch:

| Run | What changed before it | Turbo said |
| --- | --- | --- |
| 1 | nothing (first run) | cache miss, executing |
| 2 | nothing | cache hit, `1 cached, 1 total` |
| 3 | one line appended to `apps/inventory/src/server/worker.main.ts` | cache miss, executing |
| 4 | that line taken out again | cache hit (the first run's hash) |
| 5 | a new `.agents/probe/a.ts`, a folder the inputs leave out | cache hit |

So turbo hashes a package task's inputs from anywhere in the repository, re-runs it when one of them changes, and
honours a `!$TURBO_ROOT$/…` exclusion. A package-qualified task also runs when turbo's `--filter` leaves its package
out (`turbo run lint @beep/repo-cli#throw:check --filter=@beep/identity --dry=json` lists it), so `check changed`,
which filters to the changed packages, still runs every law.

## The law names, before and after

The root tasks of `origin/main`'s `turbo.json` (75) against the laws of each tier's dry run on this branch, by name:
`loop` and `ci` run the same 75; `full` runs the same 75 beside its own package tasks `test:live` and `verify`, as on
main.

## Checked and not checked

Checked: the runs above; `config-sync --check`, `docs check`, `laws registry-order` and `laws model-inputs` pass;
`bun run check:changed` passes (176 tasks, `@beep/repo-cli#throw:check` and `#words:check` among them); the CLI's
tests of the check, the commands page, the config sync, turbo's cache and create-package's parity pass, `CheckPackages.test.ts` now
asserting that `@beep/repo-cli#words:check` is found and that each law has a script in the package that owns its task.

Not checked here: a full `bun run check` (CI runs it), and the shared remote cache's replay of a package law (the
local cache is what the runs above read).
