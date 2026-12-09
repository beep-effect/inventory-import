---
type: Goal
title: Turbo's remote cache for every agent, worktree and machine
description: One `beep cache enroll` per machine, a write token per machine and a runner that decides each run's cache, so every worktree on the four enrolled machines reads and writes the shared turbo cache.
status: active
from: explorations/turbo-remote-cache
---

# Turbo's remote cache for every agent, worktree and machine

## Objective

An agent in a fresh worktree on DankStation, beep-worker, dankserver or tbk-worker runs the repository's check commands and replays what CI and every other worktree already ran, and its own results are replayed by its pull request's CI, with no step taken in that worktree. The [approved brief](../../explorations/turbo-remote-cache/BRIEF.md) maps the work to existing code.

## Non-goals

- The pre-push hook: it reads the machine's local folder and writes nothing, as [decided](../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md).
- CI's posture: a pull request reads, the one forced run writes, a fork gets nothing. Where the forced run is belongs to [ci-plan](../ci-plan/SPEC.md).
- A bare `bunx turbo` outside the repository's commands.
- tom-pc-1-wsl and grok-bot-vm, until each has the `op` shim and the pinned toolchain.
- A warming job, a dashboard, signed artifacts.

## Constraints

- A token is an `op://` reference wherever it is written, and its value is never in a file, an argument or a log.
- Schema first: the enrollment's schema and the plan's, then the service's contract, then the commands ([schema-first](../../docs/standards/schema-first.md), [commands only](../../docs/standards/commands-only.md)).
- What keeps a machine's result honest is unchanged: strict `envMode`, and CI's forced run of the check job's tasks ([ci-speed](../ci-speed/PLAN.md), "What the workstation's write token rests on"; [the merge group forces and writes](../../explorations/ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes.md)).
- DankStation runs no turbo task while Benjamin's compute limit holds. tbk-worker may run one heavy command at a time.

## Acceptance

- [ ] The rule that decides a run's cache is tested as a matrix: CI, a caller's `--cache=`, `--force` and `--no-cache`, a checkout's `.env`, the machine's file, neither, a token that cannot be read, Node off the pin, Bun off the pin, and the local folder named or not.
- [ ] `bun run beep cache enroll` refuses a token that is not an `op://` reference and writes nothing then.
- [ ] In a fresh worktree on each of the four machines, with no `.env`, `bun run beep cache status` says the remote cache is read and written, or on a machine off the pins that it is read only, naming the version that differs.
- [ ] `bun run beep cache probe` stores and reads back on each of the four machines with that machine's own token.
- [ ] On tbk-worker, a task run in one worktree is replayed from the remote cache in another whose local folder is empty.
- [ ] A task run in a worktree is "cached" in the log of that commit's pull-request CI.
- [ ] A token reference that does not resolve gives a run on the local cache and one line that says why, seen once.
- [ ] DankStation's primary `.env` holds no `TURBO_TOKEN`, and `cache probe` passes there.

## Decisions

The [exploration](../../explorations/turbo-remote-cache/README.md) links the ten decisions. Benjamin [approved the brief](../../explorations/turbo-remote-cache/decisions/2026-12-05-the-turbo-remote-cache-brief-matches.md).
