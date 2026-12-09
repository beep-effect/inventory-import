---
type: Plan
title: Turbo's remote cache for every agent, worktree and machine, plan
description: The principals in beep-effect, the command and the runner here, then the tokens, the four enrollments and the replay read from real runs.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | beep-effect: `beep-worker`, `dankserver` and `tbk-worker` as write principals of the team `inventory`, merged through its gate, which deploys the cache Worker | done |
| 2 | The enrollment's schema, the plan's schema and the rule that decides a run's cache, with its matrix of tests | done |
| 3 | The service that reads the machine's file, the pins, the runtime's versions and the token; `runCheck` takes its plan in place of `cacheTokenEnv`, names the local folder, and prints the one line when the remote cache is skipped | done |
| 4 | `cache enroll`, `cache status` and `cache probe` on the repository's CLI, with the generated command page | done |
| 5 | The three tokens from Alchemy state into 1Password (`dankserver` and `tbk-worker` in their own vaults, `beep-worker` in `BEEP_SECRETS`); the four machines enrolled; `cache probe` on each | done |
| 6 | The replay on tbk-worker between two worktrees, and a worktree's task "cached" in its pull request's CI | done |
| 7 | DankStation's primary `.env` loses its three cache lines; `.env.example`, the agent guide and a page on enrolling a machine | done |

## Closing note

2026-12-09. The commands and the runner are on `main` in pull request #1376 (`b6e541819`), after the packet in #1357
and the account changes in #1379. Every acceptance line in SPEC.md is checked, each from a real run written up in
[history](history/).

What changed. A machine is enrolled once with `bun run beep cache enroll`, and every checkout and worktree on it then
reads and writes the shared turbo cache through the repository's check commands, with no `.env` and no step of its
own. `bun run beep cache status` says what a run does and why, and `bun run beep cache probe` proves it against the
Worker. A token that cannot be read gives a run on the local cache and one line, never a failure. The page is
[the machine's turbo cache](../../docs/turbo-cache.md).

What is left to others. tom-pc-1-wsl and grok-bot-vm are not enrolled, as decided; each needs the `op` shim and the
pinned toolchain first, then one `cache enroll`.

## Account changes

Each token minted, each 1Password item made and each machine enrolled is written here with its date. No item holds
more than its token, and no file here or on a machine holds a token.

2026-12-05, the cache Worker:

- `beep-worker`, `dankserver` and `tbk-worker` became write principals of the team `inventory`, by beep-effect
  [#3749](https://github.com/beep-effect/beep-effect/pull/3749). Its gate merged it and deployed the Worker.
- A token was minted for each of the three by that deploy and kept in the Alchemy state of beep-effect's `prod`
  stage. `dankstation` was a principal already, with its token.

2026-12-05, 1Password, each item an API credential whose `credential` field is the token, sent from Alchemy state
on standard input:

- `Inventory turbo cache tbk-worker` in the vault `tbk-worker-development`.
- `Inventory turbo cache dankserver` in the vault `dankserver-worker-development`.
- `Inventory turbo cache beep-worker` in the vault `BEEP_SECRETS`.
- `Inventory turbo cache dankstation` in `BEEP_SECRETS` was there before and is unchanged.

2026-12-05, the machines, each with `bun run beep cache enroll`, which wrote
`~/.config/beep/inventory-import/turbo-cache.json` for the machine's user:

- DankStation as `dankstation`.
- dankserver as `dankserver`.
- tbk-worker as `tbk-worker`.
- beep-worker as `beep-worker`.

2026-12-05, beep-worker's Bun. A file `~/.local/bin/bun`, version 1.4.2, stood before the mise shims on `PATH`, so
the repository's pin of 1.4.4 did not reach a run there: its runs read the cache and published nothing, and
`patches:installed` failed. Now:

- `~/.local/bin/bun` and `bunx` are links to the mise shims. The old files are beside them as `bun-1.4.2.bak` and
  `bunx-1.4.2.bak`.
- `~/.config/mise/config.toml` names `bun = "1.4.2"` as the machine's own Bun, so a project with no pin gets what it
  got before. The file as it was is `config.toml.pre-bun-global.bak` beside it.
- To undo: `mise unuse -g bun`, then move the two `.bak` files back over the links.

Not enrolled, as [decided](../../explorations/turbo-remote-cache/decisions/2026-12-05-the-four-machines-with-1password-first.md):
tom-pc-1-wsl and grok-bot-vm, which have neither the `op` shim nor the pinned toolchain yet.
