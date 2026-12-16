---
type: Decision
title: "A rewrite in a repository with no pull requests lands on its local main"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Merge locally, push private main"
  - "Merge locally, no push"
  - "Leave the branches"
recommended: "Merge locally, push private main"
answer: "Merge locally, push private main"
decides: goals/onepassword-write-route#5
---

Three repositories held the rewrite on a local branch: beep-effect-private, which publishes straight to its private
`main`, and Sutton and Knowledge, which have no remote.

I chose; the agent recommended the same: each local `main` takes the branch, and beep-effect-private's `main` is
pushed, for these three repositories only. The push itself did not happen from the agent's session: this
repository's Bash hook refuses any push to a `main` and says I run it. beep-effect-private's local `main` is one
commit ahead until I push it.
