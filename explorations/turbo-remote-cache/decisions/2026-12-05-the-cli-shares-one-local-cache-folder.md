---
type: Decision
title: "The CLI shares one local cache folder per machine when none is named"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, default it in the CLI"
  - "No, remote only"
recommended: "Yes, default it in the CLI"
answer: "Yes, default it in the CLI"
---

Question: DankStation shares one local turbo cache folder across its checkouts through `TURBO_CACHE_DIR` in
`~/.zshenv`. The other machines name none, so each worktree keeps its own `.turbo/cache` (24 on tbk-worker). Does
the CLI default the local cache folder to `~/.cache/beep/turbo` when `TURBO_CACHE_DIR` is unset, as beep-effect's
CLI does?

Answer: yes. When `TURBO_CACHE_DIR` is unset and the arguments carry no `--cache-dir`, the runner gives turbo
`~/.cache/beep/turbo`. A folder named either way still wins, and CI keeps its runner's own.
"I chose; the agent recommended the same."

Rationale: worktrees on one machine replay each other's results from disk, with no download and no 1Password, and
[the pre-push hook](../../ideal-architecture/decisions/2026-12-04-check-footprint-what-the-pre-push-hook-may-replay.md)
has a shared cache to read on every machine. Rejected: sharing through the remote cache alone, where every
worktree downloads what a sibling already holds and a machine without a token shares nothing.

Reverse: the runner stops naming a folder, and each worktree keeps its own again.
