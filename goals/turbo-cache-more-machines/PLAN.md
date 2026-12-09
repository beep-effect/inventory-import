---
type: Plan
title: Turbo's remote cache on tom-pc-1-wsl and grok-bot-vm, plan
description: The two principals in beep-effect, tom-pc-1-wsl's 1Password route and pinned Node, its enrollment, then grok-bot-vm when it is awake.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | beep-effect: `tom-pc-1-wsl` and `grok-bot-vm` as write principals of the team `inventory`, merged through its gate, which deploys the cache Worker | done |
| 2 | tom-pc-1-wsl without sudo: the 1Password CLI in the user's home, the agent shim before it on `PATH`, the repository's pinned Node and Bun in its checkouts, a worktree of `main` | done |
| 3 | The vault `tom-pc-1-wsl-worker-development` and a service account that reads and writes only it; its credential installed on tom-pc-1-wsl | done |
| 4 | tom-pc-1-wsl's token from Alchemy state into its vault; `cache enroll`, `cache status` and `cache probe` there | done |
| 5 | grok-bot-vm, awake: the survey (1Password, Node, Bun), the agent shim before its `op`, the pinned Node in its checkouts with a backup and the undo written here, a worktree of `main` | done |
| 6 | grok-bot-vm's token from Alchemy state into `BEEP_SECRETS`; `cache enroll`, `cache status` and `cache probe` there | todo |
| 7 | The close: the exploration's page, the closing note here | todo |

## Blocker

Step 6 waits on Benjamin: grok-bot-vm sleeps when the Grok Bot computer view closes, and on 2026-12-09 he closed it
before the Worker's deploy had minted the machine's token, choosing to finish later. He says when it is awake again;
the machine is then enrolled and probed, and its token goes from Alchemy state into `BEEP_SECRETS` first.

How grok-bot-vm reads its token was his to decide only if the survey found a case the decisions do not cover, and it
did not: the machine has a service account that reads `BEEP_SECRETS` and no vault of its own, so its token is an item
there
([a token lives in its machine's own vault where it has one](../../explorations/turbo-remote-cache/decisions/2026-12-05-a-token-lives-in-its-machines-own-vault.md)),
as beep-worker's is.

## Account changes

Each token minted, each 1Password item made, each machine enrolled and each change to a machine's toolchain is
written here with its date, as in [the first goal's plan](../turbo-remote-cache/PLAN.md#account-changes).

2026-12-09, the cache Worker:

- `tom-pc-1-wsl` and `grok-bot-vm` became write principals of the team `inventory`, by beep-effect
  [#3759](https://github.com/beep-effect/beep-effect/pull/3759), merged through its gate as `01c9a575d`. The
  deploy it started, [run 48256067316](https://github.com/beep-effect/beep-effect/actions/runs/48256067316), succeeded.
- A token was minted for each by that deploy and is kept in the Alchemy state of beep-effect's `prod` stage.
  grok-bot-vm's waits there: no 1Password item holds it yet.

2026-12-09, 1Password:

- The vault `tom-pc-1-wsl-worker-development`, made by the agent in Benjamin's signed-in browser at his word.
- The service account `tom-pc-1-wsl worker`: no vault creation, read and write on that vault only, no environment.
  The agent filled the form and stopped before the last step; Benjamin created the account, so its token was shown
  to him only, and he handed it over in a private card.
- That credential is `~/.config/op/agent-service-account.env` (mode 0600) on tom-pc-1-wsl, sent over SSH on standard
  input. `op whoami` there says a service account, and `op vault list` names that one vault. The copy the card left
  on the workstation is removed.
- `Inventory turbo cache tom-pc-1-wsl` in that vault, an API credential whose `credential` field is the token, sent
  from Alchemy state on standard input over SSH and stored on the machine through its own service account. It is the
  vault's one item, and the field reads back as 64 bytes, as the other machines' tokens do.

2026-12-09, the enrollment of tom-pc-1-wsl, in its worktree of `main` with no `.env`:

- `bun run beep cache enroll --principal tom-pc-1-wsl` with the reference
  `op://tom-pc-1-wsl-worker-development/Inventory turbo cache tom-pc-1-wsl/credential` answered "Enrolled this
  machine as tom-pc-1-wsl on team inventory (the Worker answered 200)" and wrote
  `~/.config/beep/inventory-import/turbo-cache.json`, mode 0600, which holds the reference and no token.
- `cache status`: "Node: pinned 22.23.4, found 22.23.4 (on the pin)", "Bun: pinned 1.4.4, found 1.4.4 (on the
  pin)", "Token: read with op read.", "Cache: remote read and write as tom-pc-1-wsl (this machine's enrollment)".
- `cache probe`: the PUT answered 200, the GET answered 200 and the bytes read back matched: "Probe passed: this
  machine reads and writes the remote cache."

2026-12-09, tom-pc-1-wsl, all in the home of the user `agent`, no sudo:

- The 1Password CLI 2.43.0 from 1Password's own archive, its signature checked against their code-signing key, at
  `~/.local/opt/1password-cli/op`. The agent shim the other machines use is `~/.local/bin/op`, before it on `PATH`.
- `~/.local/bin/node`, `npm` and `npx` are links to the mise shims; the links that stood there, to a Node 24.22.1,
  are beside them as `<name>.before-mise-shim`. mise's own default is that same 24.22.1, so a directory with no pin
  gets what it got before, and this repository gets its pinned 22.23.4. Bun was on its pin already.
- Checking the signature made `~/.gnupg` and started the user's `gpg-agent` and `dirmngr`.
- A worktree of `main` at `.claude/worktrees/turbo-cache-enroll`, on the branch
  `turbo-cache-more-machines/enroll-tom-pc-1-wsl`. `cache status` there before the enrollment: both versions on the
  pin, not enrolled.
- To undo: `for n in node npm npx; do rm ~/.local/bin/$n && mv ~/.local/bin/$n.before-mise-shim ~/.local/bin/$n; done`;
  `rm ~/.local/bin/op ~/.config/op/agent-service-account.env ~/.config/beep/inventory-import/turbo-cache.json &&
  rm -r ~/.local/opt/1password-cli`; remove the worktree and its branch.

2026-12-09, grok-bot-vm, in the home of the user `box`:

- The survey. A service account's credential was there and reads `BEEP_SECRETS` only. `~/.local/bin/op` was the
  1Password CLI itself (2.42.0), with no agent shim before it, so a plain `op` looked for the desktop app and failed.
  Node was 24.22.1 from `/usr/local/bin`, before mise; Bun was 1.4.4, on the pin.
- The CLI moved to `~/.local/opt/1password-cli/op`, and the agent shim is `~/.local/bin/op`. `op whoami` now says a
  service account, and `op vault list` names `BEEP_SECRETS`.
- `~/.local/bin/node`, `npm` and `npx` are links to the mise shims (nothing stood there before), and
  `~/.config/mise/config.toml` names `node = "24.22.1"` as the machine's own, so a directory with no pin, and
  beep-effect's checkout, get what they got before. The file as it was is `config.toml.before-node-global` beside it.
  Read with the `PATH` the machine's T3 server gives its agents: 24.22.1 in `/` and in beep-effect, 22.23.4 and Bun
  1.4.4 in this repository.
- A worktree of `main` at `.claude/worktrees/turbo-cache-enroll`, on the branch
  `turbo-cache-more-machines/enroll-grok-bot-vm`. `cache status` there: both versions on the pin, not enrolled.
- To undo: `rm ~/.local/bin/node ~/.local/bin/npm ~/.local/bin/npx`;
  `mv ~/.config/mise/config.toml.before-node-global ~/.config/mise/config.toml`;
  `mv ~/.local/opt/1password-cli/op ~/.local/bin/op`; remove the worktree and its branch.
