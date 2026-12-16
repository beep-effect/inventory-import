---
type: Exploration
title: Turbo's remote cache for every agent, worktree and machine
description: How every worktree on every T3 Code machine reads and writes this repository's team on the shared turbo cache, set up through the repository's CLI.
status: graduated
stage: graduated
next: Nothing; the goals turbo-remote-cache and turbo-cache-more-machines are done.
---

# Turbo's remote cache for every agent, worktree and machine

The shared cache exists: beep-effect's cache Worker serves this repository's team, `inventory`, and three tokens were issued for it ([ci-cache](../../goals/ci-cache/SPEC.md)). A pull request's CI reads it, CI's forced run writes it, and the workstation's primary clone writes it from its untracked `.env`. A linked worktree has no `.env`, so an agent working where the rules send it reads and writes nothing remote. The other T3 Code machines hold no token for this team. [Benjamin's request](CAPTURE.md) asks for both, through a command of the repository's CLI. The [current state](research/01-current-state.md) traces what each checkout and machine has today.

## Decisions and goal

Benjamin chose [one write token per machine](decisions/2026-12-05-one-write-token-per-machine.md), for [the four machines that have 1Password](decisions/2026-12-05-the-four-machines-with-1password-first.md), each [enrolled once](decisions/2026-12-05-a-machine-is-enrolled-once.md) through the CLI. A token that cannot be read [never stops a check](decisions/2026-12-05-an-unreadable-token-never-stops-a-check.md). A machine off the pins [publishes nothing](decisions/2026-12-05-a-machine-off-the-pins-publishes-nothing.md). The runner [shares one local folder](decisions/2026-12-05-the-cli-shares-one-local-cache-folder.md) per machine. Each token lives in [its machine's own vault](decisions/2026-12-05-a-token-lives-in-its-machines-own-vault.md), and [the agent does the beep-effect side](decisions/2026-12-05-the-agent-does-the-beep-effect-side.md). DankStation's primary clone [loses its cache lines](decisions/2026-12-05-the-primary-clones-env-loses-its-cache-lines.md). Benjamin [approved the brief](decisions/2026-12-05-the-turbo-remote-cache-brief-matches.md).

tom-pc-1-wsl and grok-bot-vm were deferred until each has the `op` shim and the pinned toolchain. On 2026-12-09 Benjamin asked for both, in a second goal, [turbo-cache-more-machines](../../goals/turbo-cache-more-machines/SPEC.md): tom-pc-1-wsl through [its own service account and vault](decisions/2026-12-09-tom-pc-1-wsl-gets-its-own-service-account-and-vault.md), grok-bot-vm with [its principal now and its enrollment when it is awake](decisions/2026-12-09-grok-bot-vm-gets-its-principal-now-and-is-enrolled-when-awake.md).

List the goals and their status with `bun run beep docs links explorations/turbo-remote-cache`, or search the goal specifications with `rg -l "^from: explorations/turbo-remote-cache$" goals/*/SPEC.md`.

## Trail

- 2026-12-05 — Opened from [Benjamin’s request](CAPTURE.md). Read the cache's decisions and code here, beep-effect's cache Worker and its CLI, and probed the linked T3 Code machines.
- 2026-12-05 — Benjamin chose a write token per machine, the four machines with 1Password, one enrollment per machine and a local run when the token cannot be read.
- 2026-12-05 — Benjamin chose the pin guard, the agent for the beep-effect side, each token's vault and the shared local folder.
- 2026-12-05 — Benjamin approved the brief. Graduated to the turbo-remote-cache goal.
- 2026-12-09 — The turbo-remote-cache goal closed. Benjamin asked for tom-pc-1-wsl and grok-bot-vm next and chose how each joins. Opened the turbo-cache-more-machines goal.
- 2026-12-09 — tom-pc-1-wsl and grok-bot-vm enrolled and probed. The turbo-cache-more-machines goal closed.
