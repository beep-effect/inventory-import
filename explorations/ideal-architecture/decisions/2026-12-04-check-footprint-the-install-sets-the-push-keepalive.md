---
type: Decision
title: "The repository's install sets the SSH keepalive a push needs"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The repo's install sets it"
  - "My ~/.ssh/config, by me"
  - "Document it only"
recommended: "The repo's install sets it"
answer: "The repo's install sets it"
decides: goals/check-footprint#2
---

I chose that the repository sets the keepalive itself: `bun install`'s prepare step, which already writes the
merge driver into the clone's git config, also writes `core.sshCommand` with `ServerAliveInterval=30`. Every
clone and worktree of this repository gets it, and no file of the host changes. The agent recommended the same.

Why it is needed: a `git push` opens its SSH connection first and then holds it open and silent while the
pre-push hook runs, 17 to 37 minutes on 2026-12-04. One push that day was dropped after the hook had passed
(exit 141, nothing on the remote). With a keepalive every 30 seconds, four of four pushes landed.

Turned down: a line in my own `~/.ssh/config`, which covers every repository on the workstation but is a host
setting a fresh machine would not have. Also turned down: only documenting the variable to pass, which leaves a
session that forgets it to lose a push after a full hook run.
