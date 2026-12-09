---
type: Goal
title: Turbo's remote cache on tom-pc-1-wsl and grok-bot-vm
description: The two machines the first goal deferred each get a write principal, a way to read their token as a 1Password reference and one `beep cache enroll`.
status: active
from: explorations/turbo-remote-cache
carriedFrom: goals/turbo-remote-cache
---

# Turbo's remote cache on tom-pc-1-wsl and grok-bot-vm

## Objective

An agent in a worktree on tom-pc-1-wsl or grok-bot-vm runs the repository's check commands and replays what CI and
the other machines already ran, as on the four machines [turbo-remote-cache](../turbo-remote-cache/SPEC.md)
enrolled. Benjamin opened this on 2026-12-09 with "enroll tom-pc-1-wsl and grok-bot-vm next", and chose how each
joins: tom-pc-1-wsl through
[its own service account and vault](../../explorations/turbo-remote-cache/decisions/2026-12-09-tom-pc-1-wsl-gets-its-own-service-account-and-vault.md),
grok-bot-vm with
[its principal now and its enrollment when awake](../../explorations/turbo-remote-cache/decisions/2026-12-09-grok-bot-vm-gets-its-principal-now-and-is-enrolled-when-awake.md).

## Non-goals

- Any change to the commands or the runner: `cache enroll`, `cache status` and `cache probe` are used as they are.
- `BEEP_SECRETS` on tom-pc-1-wsl. That machine reads one vault, which holds one token.
- Waking grok-bot-vm. It is enrolled when Benjamin has opened the Grok Bot computer view and says so, which he did
  on 2026-12-09.
- sudo on tom-pc-1-wsl, and any client data there.

## Constraints

- A token is an `op://` reference wherever it is written, and its value is never in an argument or a log. It goes
  from Alchemy state to 1Password on standard input.
- The service account and the vault for tom-pc-1-wsl are Benjamin's to create: no agent's service account can create
  either.
- tom-pc-1-wsl is a PC in use: one substantive job at a time there.
- DankStation runs no check, test or turbo task while Benjamin's compute limit holds.
- Whatever is changed on a machine to bring it onto the pinned toolchain keeps a backup beside it, and the plan says
  how to undo it.

## Acceptance

- [x] beep-effect's cache Worker names `tom-pc-1-wsl` and `grok-bot-vm` as write principals of the team
      `inventory`, merged through its gate and deployed; the plan links the pull request and the deploy's run.
- [x] On tom-pc-1-wsl, `op whoami` says the user type is a service account and `op vault list` names one vault.
- [x] In a worktree of `main` on tom-pc-1-wsl, with no `.env`, `bun run beep cache status` says the remote cache is
      read and written and names no version that differs.
- [x] `bun run beep cache probe` stores and reads back on tom-pc-1-wsl with that machine's own token.
- [x] On grok-bot-vm, `node --version` and `bun --version` in the repository print the pinned 22.23.4 and 1.4.4, and
      the plan says what was changed to get there and how to undo it.
- [ ] In a worktree of `main` on grok-bot-vm, with no `.env`, `bun run beep cache status` says the remote cache is
      read and written and names no version that differs.
- [ ] `bun run beep cache probe` stores and reads back on grok-bot-vm with that machine's own token.

## Decisions

The two decisions above open the goal. The first goal's decisions bind this one too, through the
[exploration](../../explorations/turbo-remote-cache/README.md): chiefly
[one write token per machine](../../explorations/turbo-remote-cache/decisions/2026-12-05-one-write-token-per-machine.md),
[a machine is enrolled once](../../explorations/turbo-remote-cache/decisions/2026-12-05-a-machine-is-enrolled-once.md)
and
[a token lives in its machine's own vault](../../explorations/turbo-remote-cache/decisions/2026-12-05-a-token-lives-in-its-machines-own-vault.md).

How grok-bot-vm reads its token needed no new decision. The survey of 2026-12-09 found a service account there that
reads `BEEP_SECRETS` and no vault of the machine's own, which is the case the last of those three settles: its token
is an item in `BEEP_SECRETS`, as beep-worker's is.
