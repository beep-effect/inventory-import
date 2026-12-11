---
type: Decision
title: "Pull requests merge through a check at merge, `bun run beep pr merge`"
date: 2026-11-30
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Pr/Pr.command.ts
---

Asked by dialog on 2026-11-30, after [the merge queue was set to wait for the move to
beep-effect](2026-11-30-the-merge-queue-waits-for-the-move-to-beep-effect.md) and Benjamin asked for "assurance
locally that main wont be red when PRs are opened". Found in [reference-grade](../../../goals/reference-grade/PLAN.md)'s
step 2: of the 21 causes of a red `main` on CI, six were two branches that met and fourteen were pull requests merged
while their own run was red or still running. A check when a pull request is opened or pushed tests the tree its CI
run already tests, so it would have stopped none of them; `main` goes red at the merge.

- Question: where does the check that keeps `main` green run, until the merge queue can?
- Answer: "Check at merge (Recommended)". I chose; the agent recommended the same. `bun run beep pr merge <n>`
  reads `main`'s last finished push run and refuses while it is red, unless the pull request names the job it mends
  (the red-main stop, folded in); refuses while any job of the pull request's own CI run on its head is red or still
  running; when `main` has moved since the `main` that run tested, merges the head into the current `main` in a
  scratch worktree and runs the tasks the difference reaches there; then merges at once with `--match-head-commit`,
  and checks again if `main` moved meanwhile. CI publishes the `main` each pull request's run tested. The hook that
  refuses `gh pr create` refuses `gh pr merge` too.
- He was told: his own merges go through it as well, and `--auto` merging ends for the pull requests it gates, since
  an automatic merge lands later on a `main` nobody checked.
- Rejected: a check when a pull request is opened or pushed (it catches what CI already shows, minutes earlier, and
  stops no merge); a red-main stop on its own (one read of GitHub, but it stops the persistence of a red, not its
  causes).
- Still open, said with it: two merges within the seconds between the last read of `main` and the merge. Only the
  merge queue, after the move, closes that.
- Where: `packages/tooling/tool/cli/src/commands/Pr/PrMerge.*`, `PrHook.rules.ts`, `ci.yml` (`rest`, the step that
  names the `main` it tested), `CLAUDE.md` (how a merge is asked for), reference-grade's step 3b.
- Reverse: take the `merge` refusal out of `PrHook.rules.ts`; `gh pr merge --auto` works again, and the command
  stays as a choice.
