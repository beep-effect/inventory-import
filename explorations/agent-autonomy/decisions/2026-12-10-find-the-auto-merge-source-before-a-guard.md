---
type: Decision
title: "Find the auto-merge source before building a guard"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Find the source first"
  - "Guard loop now, then find it"
  - "Restore watches, live with it"
recommended: "Find the source first"
answer: "Find the source first"
---

# Find the auto-merge source before building a guard

## Question

[Dropping the T3 watches](2026-12-10-sessions-follow-their-pull-requests-with-gh-not-a-t3-watch.md) ruled the watch
out. Pull requests nobody ever watched got auto-merge as `kriegcloud` soon after they were opened: #1588 after 34 s,
#1567 after 1.5 min, #1572 after 3 min and #1560 after 4 min. The repository already has `allow_auto_merge` off, so the
event is most likely the merge queue's "merge when ready": a plain `gh pr merge` run while required checks are still
pending. The likely source is a Codex or Gemini lane on a remote machine, where no Bash hook refuses `gh pr merge`.
What now?

## Answer

Find the source first. I chose; the agent recommended the same. Every lane reports the exact `gh` and `bun run beep`
commands it ran around opening each pull request. Owners clear auto-merge where it appears, and T3 watches stay off
until the cause is known. If a lane is the cause, every lane's brief gets an explicit line never to run `gh pr merge`,
and the remote machines get the same Bash hook DankStation's Claude sessions have.

## How to reverse

If no lane accounts for it, choose again between a guard that clears auto-merge on every open pull request and
restoring the watches.
