---
type: History
title: "orchestrate, step 9: the merge fence"
description: How `pr merge` now refuses a session that neither owns the pull request nor holds the orchestrator role, what it reads in which order, and what that asks of the orchestrator once it lands.
---

# Step 9: the merge fence

Benjamin chose [only the owner or the holder merges a pull request](../decisions/2026-12-09-only-the-owner-or-the-holder-merges-a-pull-request.md).
`bun run beep pr merge <n>` now checks that before anything else.

## What it reads, in order

1. The pull request's body, through the gate's own `MergeGitHub.target`, and its provenance footer, through the
   footer's parser. When the footer names this session among those that opened or pushed the pull request, the gate
   goes on and reads nothing else. An owner merges its own exactly as before, whatever the role's record says and
   whether or not it can be read.
2. Otherwise the role's record on `refs/beep/orchestrator`. The gate goes on only when this session holds the current
   generation: the record is not released, its lease has not lapsed, and its holder is this session. It says so on
   one line. A session is matched by its T3 thread id when it has one, else by its harness session id, the same way
   the record matches a holder.
3. Anything else is refused, naming the pull request's owners (or that it has no footer) and the role's holder (or
   that the record is empty, released or lapsed). A session that owns nothing is also refused when the record cannot
   be read. The fence refuses rather than lets through.

## What it asks of the orchestrator

From the moment this lands, a session that merges other sessions' pull requests must hold the role first:
`bun run beep orchestrator claim`, then `renew` at each sweep. With an empty record, only owners merge. Goal runs
open their own pull requests, so their footers name them and their merges are unchanged.

## Checked

Nothing was run on this machine (no local checks). The rules' tests are in `test/Orchestrator.test.ts`, "the merge
fence", and run in the pull request's CI. `bun run beep docs commands --write` loaded the CLI and rewrote the
`pr merge` row. Not verified: a live refusal on GitHub. That is step 10's rehearsal.
