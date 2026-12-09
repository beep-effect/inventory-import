---
type: Plan
title: Turbo's remote cache on tom-pc-1-wsl and grok-bot-vm, plan
description: The two principals in beep-effect, tom-pc-1-wsl's 1Password route and pinned Node, its enrollment, then grok-bot-vm when it is awake.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | beep-effect: `tom-pc-1-wsl` and `grok-bot-vm` as write principals of the team `inventory`, merged through its gate, which deploys the cache Worker | doing |
| 2 | tom-pc-1-wsl without sudo: the 1Password CLI in the user's home, the agent shim before it on `PATH`, the repository's pinned Node and Bun in its checkouts, a worktree of `main` | doing |
| 3 | Benjamin creates the vault and a service account that reads and writes only it; its credential is installed on tom-pc-1-wsl | todo |
| 4 | tom-pc-1-wsl's token from Alchemy state into its vault; `cache enroll`, `cache status` and `cache probe` there | todo |
| 5 | grok-bot-vm, once Benjamin says it is awake: the survey (1Password, Node, Bun), how it reads its token, its token into 1Password, `cache enroll`, `cache status` and `cache probe` | todo |
| 6 | The close: the exploration's page, the closing note here | todo |

## Blocker

Step 3 waits on Benjamin: the vault and the service account are his to create. Step 5 waits on him too: grok-bot-vm
sleeps until he opens the Grok Bot computer view.

## Account changes

Each token minted, each 1Password item made, each machine enrolled and each change to a machine's toolchain is
written here with its date, as in [the first goal's plan](../turbo-remote-cache/PLAN.md#account-changes).

Nothing yet.
