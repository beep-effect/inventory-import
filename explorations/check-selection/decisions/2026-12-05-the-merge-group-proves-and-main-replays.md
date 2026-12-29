---
type: Decision
title: "The merge group proves the tree that lands; the push to main replays it, with a nightly full run behind"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The merge group proves; main replays"
  - "The group runs everything; main replays"
  - "Keep all three as they are"
recommended: "The merge group proves; main replays"
answer: "The merge group proves; main replays"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-11-29-change-classification-round-three-main-a-change-to-the-rules#main always runs everything"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-a-merge-group-is-compared-with-the-group-ahead-of-it#the merge group asks the profile against main"
---

# The merge group proves and main replays

## Question

The merge that lands is checked three times: the pull request's run (selected by the profile), the merge group
(every job, no profile) and the push to `main` (every job, forced). The group and the push run on the same tree.
Which run owns full certainty? ([research 02](../research/02-what-this-repository-runs-today.md), "The merge queue
against the pull request" and gaps 2 and 9.)

## Answer

Benjamin chose "The merge group proves; main replays"; the agent recommended the same (dialog, 2026-12-05).

- The merge group is the proof of the exact tree that lands. It asks the profile, against `main`.
- The push to `main` no longer forces. It replays the group's results from the shared cache and writes the cache.
- A forced run of everything on `main` each night is the backstop for a wrong skip.

"Main always runs everything", from change classification round three, is superseded in that part. The rest of
round three stands until its own question is asked: a change to the rules runs everything, the preview and fallow
follow the profile, a skip is replayed over history before it is enforced.

## Options

- **The merge group proves; main replays.** About 10,800 job-minutes a day at the measured volume (the forced push
  about 8,500, the unasked groups about 2,300). A wrong skip is found by the nightly run, not within one push.
- **The group runs everything; main replays.** A wrong skip on a pull request is caught before it lands; saves the
  8,500 only.
- **Keep all three as they are.** `main` turns red within one run on any wrong skip; no saving.

Recommended: the first. The queue did not exist when round three was decided; since it does, the forced push
re-proves a tree the group has just proved.

## What a goal must settle before it builds this

Who may write the shared cache (today only `main`'s push and the workstation; a replaying push writes nothing new
unless the group's results reach the cache), what the group's base is when groups are stacked, and what the nightly
run does when it is red.

## Reversing it

A new answered decision that supersedes this one restores the forced push; nothing stored changes.
