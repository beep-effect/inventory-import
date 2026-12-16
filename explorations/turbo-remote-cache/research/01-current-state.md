---
type: Research
title: The shared turbo cache today, by checkout and by machine
description: What reads and writes the inventory team's cache on 2026-12-05, what a worktree and each T3 Code machine lack, and what beep-effect's CLI does that this repository's does not.
---

# The shared turbo cache today, by checkout and by machine

Read from the code and from a read-only probe of each linked T3 Code machine on 2026-12-05. No check, test or
turbo task was run for it.

## What exists

The cache is beep-effect's Worker over R2, `https://beep-turbo-cache.beep-effect.workers.dev`. Its policy
(`cachePolicy` in beep-effect's `packages/tooling/infra/turbo-cache/src/Worker.ts`) gives this repository the team
`inventory` with three principals: `ci-pr` reads, `ci-main` and `dankstation` write. A token of one team is refused
for another, and artifacts expire after 30 days.

| Who | Reads | Writes | Where its settings come from |
| --- | --- | --- | --- |
| A pull request's CI | yes | no | `bun run beep ci shared-cache`, from GitHub's variables and the read token |
| A push to `main` | yes | yes, every check task forced | the same command, with the write token of the `turbo-cache-write` environment. [ci-plan](../../../goals/ci-plan/SPEC.md) moves this forced run to the merge group |
| DankStation's primary clone | yes | yes | three lines of its untracked `.env` |
| A linked worktree, on any machine | no | no | it has no `.env` |
| Every other machine | no | no | none holds a token for this team |

[ci-cache](../../../goals/ci-cache/SPEC.md) closed with the pull-request half seen working: a change to one
package replayed 129 of 136 tasks. The half that reads "a commit that passed `bun run check` locally replays on its
pull request" was not read from a run.

## Why a worktree gets nothing

Every turbo run of the repository's commands starts in one place, `runCheck` in
[CheckRunner.task.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts). It spawns turbo
with the process's own environment. Bun loads `.env` from the checkout the command runs in, and `.env` is untracked,
so `git worktree add` does not carry it. The rules send every agent to a worktree
(`.claude/worktrees/<lane>`, and T3 Code's `~/.t3/worktrees/inventory-import/<id>`), so the checkouts where the
work happens are the ones with no cache.

Counted on 2026-12-05: git lists 227 linked worktrees of DankStation's clone, with 189 folders under
`.claude/worktrees/` and 33 under `~/.t3/worktrees/inventory-import/`. None of those looked at has a `.env`.
tbk-worker has 24 linked worktrees, none with a `.env`.

## Three things beside the gap

- **The token on DankStation is a raw value.** The primary clone's `.env` holds `TURBO_TOKEN` as the token
  itself, not as an `op://` reference, against `.env.example`'s rule. The 1Password item exists
  (`Inventory turbo cache dankstation` in `BEEP_SECRETS`), so the line can become a reference.
- **A token that cannot be read stops the run.** `cacheTokenEnv` fails with "Could not read the cache token" when
  `op read` fails. With one checkout that was a fair signal. With every agent on four machines it turns one
  1Password outage into no checks anywhere.
- **Nothing compares the runtime with the pins.** `.tool-versions` (Node 22.23.4) and `.bun-version` (1.4.4) are in
  every task's hash as files. The Node and Bun that ran the task are not. beep-worker runs Bun 1.4.2 and
  tom-pc-1-wsl runs Node 24.22.1.

## The machines

| Machine | User | CPUs, memory | `op` shim | Vaults it reads | Clone's `.env` | `TURBO_CACHE_DIR` | Linked worktrees | Node, Bun |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| DankStation | elpresidank | 64, 134 GiB | yes | ten, `BEEP_SECRETS` among them | cache lines, raw token | `~/.cache/beep/turbo` (`~/.zshenv`) | 227 | 22.23.4 through mise, 1.4.4 |
| beep-worker | elpresidank | 4, 14 GiB | yes | `BEEP_SECRETS` | none | unset | 0 | 22.23.4, 1.4.2 |
| dankserver | worker | 8, 15 GiB | yes | `BEEP_SECRETS`, `dankserver-worker-development` | none | unset | 0 | 22.23.4, 1.4.4 |
| tbk-worker | worker | 12, 47 GiB | yes | `BEEP_SECRETS`, `tbk-worker-development` | none | unset | 24 | 22.23.4, 1.4.4 |
| tom-pc-1-wsl | agent | 6, 23 GiB | none | none | none | unset | 0 | 24.22.1, 1.4.4 |
| grok-bot-vm | not reached | | | | | | | |

Every reachable machine has turbo 2.11.13 installed in its clone and gets `401` from the Worker's status address in
under 80 ms, so the network path is open and only the token is missing. On beep-worker `op-doctor` exits 6 with six
failing lines while `op vault list` still answers. beep-worker and dankserver hold beep-effect's own cache settings
under `~/.config/beep/r2-cache/`, for the team `team_beep` through a loopback proxy. Nothing there is for this
repository.

## What beep-effect's CLI does

beep-effect documents its cache in `standards/turbo-remote-cache.md` and decides each run's cache in one pure
function, `resolveTurboCachePlan` (`packages/tooling/library/repo-cli-kit/src/cli/TurboCache.ts`).

| beep-effect | Here |
| --- | --- |
| A per-checkout `.env` quad, written by `bun run beep cache remote-reads`, refused unless the token is an `op://` reference | A hand-written `.env`, in the primary clone only |
| A machine is a reader unless `BEEP_TURBO_TRUSTED_WRITER=true` enrolls it | The workstation writes by [Benjamin's choice](../../ideal-architecture/DECISIONS.md) of 2026-11-26 |
| A missing, expired or denied token degrades to the local cache and the run goes on | The run stops |
| `--cache-dir=$HOME/.cache/beep/turbo` whenever none is named | Only DankStation's `~/.zshenv` names it |
| `CI=true`: the workflow owns the cache, the CLI adds nothing | The same, through `ci shared-cache` |
| A caller's `--cache=`, `--force` or `--no-cache` wins | Not handled; nothing is injected to conflict with |
| `cache warm`, `cache probe`, `cache dashboard` | None. CI's forced run warms the cache on every merge |

Its per-checkout enrollment is the part that does not fit here: it is the step a worktree would have to repeat.
Its plan function, its fail-open rule and its shared local folder carry over.

## What the Worker accepts without turbo

The Worker serves turbo's `/v8/artifacts` protocol: `GET /v8/artifacts/status`, and `PUT`, `HEAD` and `GET` of
`/v8/artifacts/<hash>?slug=<team>` with the token as a bearer. A command can therefore prove a machine's read and
write by storing a few bytes under a hash of its own and reading them back, with no turbo task run. A read token's
`PUT` is `403 read_only`, which is how a reader is told from a writer.
