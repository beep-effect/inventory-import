---
type: Decision
title: "The merge queue waits for the move to beep-effect, and main's rule for the goals"
date: 2026-11-30
state: answered
---

[A merge queue keeps main green](2026-11-30-a-merge-queue-keeps-main-green.md) cannot be carried out where the
repository is now. `kriegcloud` is a personal account (`gh api users/kriegcloud`: `"type": "User"`), and GitHub offers a
merge queue only in repositories owned by an organization; `@alchemy.run/github`'s `Ruleset` says the same of its
`mergeQueue` rule. Found in [reference-grade](../../../goals/reference-grade/PLAN.md)'s step 3 and asked by dialog on
2026-11-30, with the finding of step 2 that 8 of 20 causes of a red `main` were pull requests merged past their own red
run.

- Question: what keeps `main` green, now that this repository cannot have a queue?
- Answer: "Move to beep-effect". The repository moves into the beep-effect organization, which is public and owned by
  an organization, so the queue decision stands. The transfer is his. Until he says the move is done, only what works
  before and after it is built: the workflows run for the queue's own event (`merge_group`); the ruleset's queue is
  not switched on, and what changes after the move is listed in the plan's step 3.
- Rejected: asking every branch to be up to date (already rejected on 2026-11-30); a command that merges one pull
  request at a time (more code to own, and anyone with write access merges around it).
- Question: the admin bypass is `always`. What happens to it?
- Answer: "Once we are at a state I'm satisfied with we can fix issues on main. I don't care about this until all of
  the goals we currently have & I plan to add are completed." The bypass stays as it is, and holding `main` green
  waits until his goals are done.
- Then, the same day: "We will address main red's later. If anything we should figure out how to have assurance
  locally that main wont be red when PRs are opened." A design for that goes to him before anything is built.
- Where: `packages/infra/src/GitHub.stack.ts` (the ruleset, after the move), `.github/workflows/ci.yml`
  (`merge_group`), reference-grade's step 3, marked `waiting`.
- Reverse: take `merge_group` out of `ci.yml`; nothing else was changed.
