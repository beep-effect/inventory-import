---
type: History
title: The plan law in a merge group
description: Why the plan law refused a pull request in its merge group for another pull request's lines, where a merge group's run finds the commit its group was built on, what now compares with it, and what was not run.
date: 2026-12-05
---

# The plan law in a merge group

## What it mends

`docs check` holds a plan against `main` (the plan law) and freezes the decisions, both through one comparison,
`againstMain`: the base was the merge base of HEAD and `origin/main`, and the changed files were the tree against
it. That is right on a pull request's run and wrong in a merge group's. GitHub builds the group of the pull request
at place 3 in the queue on top of the groups at places 1 and 2, which `origin/main` does not hold yet. The merge base
with `origin/main` is then `origin/main` itself, and the diff takes in the other queued pull requests' changes as if
this one had made them.

Seen twice on 2026-12-04, in merge groups 47401787684 and 47448332544. Pull request 1126 (Drizzle, code) was
refused in its group for `goals/quality-shortlist-build/PLAN.md:136 is a line main does not have … On a branch that
changes more than Markdown`. Those lines were another pull request's: a Markdown-only one ahead of it in the queue,
which the law rightly does not compare on its own run. The group was removed after 12 minutes and the pull request
ran again.

## Where a group's base is

In a merge group's job, `actions/checkout` puts HEAD on a local branch named for the group, read from the job's
log:

```text
git checkout --progress --force -B gh-readonly-queue/main/pr-1126-473be2e26b5fdc5988157eccb702a0e5b395cbb1 refs/remotes/origin/gh-readonly-queue/main/pr-1126-473be2e26b5fdc5988157eccb702a0e5b395cbb1
```

The name is GitHub's, `gh-readonly-queue/<base branch>/pr-<number>-<base sha>`, and the 40 hex digits at its end are
the commit the group was built on: the base whose diff with HEAD is this pull request's change alone. The checkout
is whole (`fetch-depth: 0`), so that commit is there.

## What was built

- `mergeGroupBase` reads a branch name into the group's base: forty lower-case hex digits after
  `gh-readonly-queue/<anything>/pr-<digits>-`, and nothing for any other name (one that only begins or ends like a
  group's, a short or upper-case hash, another branch).
- `againstMain` reads HEAD's branch with git (`git symbolic-ref --short -q HEAD`), never from the environment, since
  turbo runs the laws with a strict environment and `GITHUB_REF` does not reach them. When the branch is a group's and
  `git merge-base --is-ancestor <sha> HEAD` answers yes, the base is that commit. A commit that is missing or not an
  ancestor answers no, and the comparison is as before (the merge base with `origin/main`, else `main`, the one on
  main's own line of two). It never fails and never compares with nothing on that account.
- `MainBase` keeps its shape. Only its `base` key's description changed, since it named the merge base alone.

## What each caller now does in a merge group

A decision or a plan "main holds" is, in a group, one the group's base holds: the base is what `main` will be when
this pull request lands, and its diff with HEAD is this pull request's change alone.

- The plan law (`planChanges`): plans are held against the group's base, and only this pull request's files decide
  whether the branch is Markdown alone. The earlier group's prose is no longer this one's.
- The freeze of the decisions (`compareDecisions`, read by `freeze` and by the who-chose check): a decision an earlier
  group added is held by the base, so this pull request may not change it, as it could not once that group merged.
  A decision new to the base is still this pull request's to bring in whole, and the who-chose fields are asked of it.
- The glossary migration (`originalOnMain`), the origins migration and the packet-goals migration read a history file
  or a page at the base. In a group they read it at the group's base, which is the state this pull request lands on.

## The decision it serves

The plan law's decision, `explorations/merge-conflicts/decisions/2026-12-03-plan-law-against-main.md`, compares a
plan "against where the branch left main". This does not change what it decided: in a merge group the commit the
group was built on is where this pull request's change starts, and comparing with it makes the comparison the
decision chose work in a merge group. The decision file is unchanged.

## Shown and not shown

Tests beside the existing ones, on fixture repositories whose commits are made in the test and whose hashes are read
from git:

- The case seen: `main` at A, a commit B with another pull request's plan prose and code, and HEAD on
  `gh-readonly-queue/main/pr-7-<B>` with this pull request's change: Markdown alone is not compared; code and a
  status cell pass; code and its own new line of prose are refused at its own line.
- The same tree on a branch with an ordinary name is compared with `main`, and the earlier group's prose is refused.
- A group name whose commit is not an ancestor of HEAD, or is not in the repository, is compared with `main`.
- The freeze in a group holds a decision the earlier group added; on an ordinary branch it comes in whole.
- The reading of a branch name, alone.

Not run here: no test, type check or law ran on the lane (Benjamin, 2026-12-04: CI is the check). Not seen in a real
merge group yet: the pull request's own run in the queue is the first.
