---
type: Brief
title: Every worktree on every enrolled machine reads and writes the shared turbo cache
description: One enrollment per machine through the repository's CLI, a write token per machine, and a runner that decides each run's cache in one place.
---

# Every worktree on every enrolled machine reads and writes the shared turbo cache

## Problem

The shared cache works for CI and for one checkout. A pull request reads the team `inventory` on beep-effect's cache Worker, CI's forced run writes it, and DankStation's primary clone writes it from its `.env`. Agents do not work there. They work in linked worktrees, which have no `.env`, and on four machines, three of which hold no token. So an agent's check replays nothing that CI or another agent already ran, and what it runs is run again by its pull request's CI. [Current state](research/01-current-state.md)

## Appetite

One implementation goal, `turbo-remote-cache`, in two pull requests here and one in beep-effect. The first pull request here is this packet and the goal's seed. The second is the command and the runner's change. It is done when a fresh worktree on each of the four machines reports the cache as readable and writable with no step taken in that worktree, and a task run in one worktree is replayed in another and by a pull request's CI.

## Sketch

- **One enrollment per machine.** `bun run beep cache enroll --principal <name> --token <op://…>` writes one file under `~/.config/beep/` holding the Worker's address, the team and the token's reference. It refuses a token that is not an `op://` reference. [A machine is enrolled once](decisions/2026-12-05-a-machine-is-enrolled-once.md)
- **The runner decides each run's cache in one function.** `runCheck` is the one place the repository's commands start turbo. A pure rule takes the environment, the machine's file, the arguments and the runtime's versions, and returns what turbo is given. On CI it adds nothing, since the workflow owns the cache there. A caller's `--cache=`, `--force` or `--no-cache` wins. A checkout's own `.env` wins over the machine's file. With neither, the run is local.
- **A token per machine.** beep-effect's policy gains `beep-worker`, `dankserver` and `tbk-worker` as writers of the team, beside `dankstation`. Each token is read from Alchemy state into 1Password and never into a file or a log. [One write token per machine](decisions/2026-12-05-one-write-token-per-machine.md), [its home](decisions/2026-12-05-a-token-lives-in-its-machines-own-vault.md), [who does it](decisions/2026-12-05-the-agent-does-the-beep-effect-side.md)
- **A cache that cannot be reached never stops a check.** A token that cannot be read gives a local run and one line saying why. [Decision](decisions/2026-12-05-an-unreadable-token-never-stops-a-check.md)
- **A machine off the pins publishes nothing.** When the Node or Bun that would run the tasks differs from `.tool-versions` or `.bun-version`, the run reads the cache and writes only locally, and says which version differs. [Decision](decisions/2026-12-05-a-machine-off-the-pins-publishes-nothing.md)
- **One local folder per machine.** With no `TURBO_CACHE_DIR` and no `--cache-dir`, the runner names `~/.cache/beep/turbo`. [Decision](decisions/2026-12-05-the-cli-shares-one-local-cache-folder.md)
- **Two commands to see it.** `bun run beep cache status` prints what a run here would do and why, without the token. `bun run beep cache probe` stores a few bytes under a hash of its own on the Worker and reads them back, which proves this machine's read and write with no turbo task run.

## Rabbit holes

- **Hash parity between a worktree and CI.** A local result is useful to CI only if both compute the same hash. Strict `envMode` is the ground for it, and ci-cache never read that half from a run. Read it once: a task run in a worktree, then "cached" for the same task in its pull request's log. If it does not replay, find the input that differs before anything else is built on it.
- **1Password's hourly limit.** One `op read` per run, on a service account allowed 1,000 reads an hour per token. An agent looping on `check:changed` stays far under it. If a machine nears it, the run falls back to local, by the rule above. Do not build a token cache on disk to avoid it.
- **Which Node the tasks get.** The CLI runs under Bun and the tasks under the Node on `PATH`. Compare the pin with the Node turbo's tasks would start, not with the CLI's own runtime.
- **DankStation's compute limit.** No turbo task runs there while it holds. `cache probe` and `cache status` are what is seen on DankStation; the replay between two worktrees is shown on tbk-worker, one heavy command at a time.
- **beep-worker's toolchain and `op-doctor`.** Its Bun is 1.4.2 and `op-doctor` exits 6 there. Enroll it, and let the pin rule hold it to reading until its Bun is 1.4.4. Repairing `op-doctor` is not this goal's.

## No-gos

- The pre-push hook stays as [decided](../ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md): it reads the machine's local folder and writes nothing.
- CI's posture does not change here: a pull request reads, the one forced run writes ([the merge group's](../ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes.md), by the ci-plan goal), a fork gets nothing.
- A bare `bunx turbo` outside the repository's commands gets nothing from the machine's file. The commands are the door.
- No raw token in any file, on any machine. tom-pc-1-wsl and grok-bot-vm wait for the `op` shim. [Decision](decisions/2026-12-05-the-four-machines-with-1password-first.md)
- No cache warming job, dashboard or signed artifacts. CI's forced run already writes on every merge.

## Map

| Slice of `turbo-remote-cache` | Starting point and proof |
| --- | --- |
| First vertical slice: the machine's file, the plan rule and the runner | [CheckRunner.task.ts](../../packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts) (`cacheTokenEnv`, `runCheck`), [PrePushCache.schema.ts](../../packages/tooling/tool/cli/src/commands/Ci/PrePushCache.schema.ts) for the folder's schema. NET-NEW: the enrollment's schema, the plan rule and its tests, `cache enroll` and `cache status`. Proof: the rule's matrix as tests, and `cache status` in a fresh worktree on DankStation. |
| The probe | NET-NEW `cache probe` over `effect/http`. Proof: read and write shown from a fresh worktree on DankStation, and `403` for the read token. |
| The principals and tokens | beep-effect's `cachePolicy` and `token.ts`; the items `Inventory turbo cache <principal>`. Proof: `cache probe` on each of the four machines. |
| The replay | Existing turbo tasks. Proof on tbk-worker: one package's `check` run in one worktree and replayed from the remote cache in another with an empty local folder; then the same task "cached" in a pull request's CI log. |
| The words | [docs/commands.md](../../docs/commands.md) (generated), [.env.example](../../.env.example), [docs/agents.md](../../docs/agents.md), a short page on enrolling a machine. DankStation's `.env` loses its raw token line. |
| Later, when tom-pc-1-wsl or grok-bot-vm has the `op` shim and the pinned toolchain | Add its principal in beep-effect and run `cache enroll` there. |
| Later, when beep-worker has a vault of its own | Move its token out of `BEEP_SECRETS` and enroll again. |
