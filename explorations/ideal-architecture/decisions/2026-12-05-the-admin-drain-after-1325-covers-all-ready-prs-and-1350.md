---
type: Decision
title: "The admin drain after #1325 covers every ready pull request and #1350"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All ready PRs plus #1350"
recommended: "All ready PRs plus #1350"
answer: "All ready PRs plus #1350"
---

Question: what does the admin drain after #1325 cover?

Answer: I chose all ready pull requests plus #1350. The agent recommended the same.

The other labels offered in the dialog were not preserved, so `options` lists only the recommended label, which was
also the answer.

Why: a ready pull request has passed its own checks and waits only on main; draining them together with #1350 empties
the queue in one pass instead of leaving it to build up behind main's repair.

Rejected: the other options were not preserved; any narrower drain leaves ready work waiting.

Reverse: record a new decision naming a different scope for a later drain.
