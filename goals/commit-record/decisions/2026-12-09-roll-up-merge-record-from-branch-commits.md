---
type: Decision
title: "A landed pull request's trailer record is rolled up from its branch commits on read"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Switch GitHub merge_commit_message to PR_BODY"
  - "Keep PR_TITLE and store the rolled-up record in git notes"
  - "Keep PR_TITLE and roll up from the branch commits on read"
recommended: "Switch GitHub merge_commit_message to PR_BODY"
answer: "Keep PR_TITLE and roll up from the branch commits on read"
decides: goals/commit-record#5
---

# A landed pull request's trailer record is rolled up from its branch commits on read

**Question.** Merging #1539 (`f21537e9e`) confirmed that GitHub's merge queue omits the pull request body from the
merge commit because the repository's `merge_commit_message` setting is `PR_TITLE`, so
`git log -1 --format='%(trailers)'` is empty. Where does a landed pull request's rolled-up trailer record live
(step 5 of the [plan](../PLAN.md))?

**Answer.** The orchestrator chose "Keep PR_TITLE and roll up from the branch commits on read" under Benjamin's
overnight delegation (`chose: orchestrator`, `asked: delegated`).

**Rationale.** A merge queue merge commit keeps both parents, so the commits the pull request introduced are already
reachable from the second parent excluding the first (`<merge>^1..<merge>^2`, `--no-merges`, avoiding double-counting
nested merges). Rolling up on read through `beep commits record <commit>` needs no GitHub repository setting change
and no extra git notes ref to sync, while `beep pr open` still writes the rolled-up `Change-Class:` and `Advances:`
trailers into the pull request body for review on GitHub.

**Reverse.** A new decision switching `merge_commit_message` to `PR_BODY` or introducing `git notes`.
