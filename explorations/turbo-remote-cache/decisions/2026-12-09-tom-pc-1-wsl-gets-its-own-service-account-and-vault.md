---
type: Decision
title: "tom-pc-1-wsl reads its cache token through its own service account and vault"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Own service account and vault"
  - "Service account on BEEP_SECRETS"
  - "Read-only token in a file"
  - "Leave tom-pc-1-wsl out"
recommended: "Own service account and vault"
answer: "Own service account and vault"
---

Question: Benjamin asked for tom-pc-1-wsl and grok-bot-vm to be enrolled next. tom-pc-1-wsl has no 1Password CLI
and no 1Password credential, and `cache enroll` accepts a token only as an `op://` reference
([a machine is enrolled once](2026-12-05-a-machine-is-enrolled-once.md)). How does tom-pc-1-wsl read its cache
token?

Answer: through its own service account and vault. "I chose; the agent recommended the same."

Rationale: the machine is a WSL distribution on an attorney's PC, so it gets the least it needs: a new 1Password
service account that reads one new vault, and that vault holds this one token. `BEEP_SECRETS` stays unreadable
there. The token is still only ever a reference, as on the four machines, and it lives in the machine's own vault
([decided](2026-12-05-a-token-lives-in-its-machines-own-vault.md)). Benjamin creates the service account and the
vault, since no agent's service account can create either; the agent installs `op` in the machine's home without
sudo, stores the token and enrolls. Rejected: a service account that reads `BEEP_SECRETS` on that PC; the write token
as a raw value in a file, refused once already
([the four machines first](2026-12-05-the-four-machines-with-1password-first.md)); leaving the machine out.

Reverse: remove the machine's enrollment file and its credential file, revoke its principal in beep-effect's cache
Worker, and Benjamin deletes the service account and the vault.
