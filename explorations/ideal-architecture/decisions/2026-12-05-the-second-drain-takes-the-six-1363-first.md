---
type: Decision
title: "The second drain takes the six pull requests, #1363 first"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "The six, #1363 first"
  - "The six plus #1365"
  - "Only #1363"
recommended: "The six, #1363 first"
answer: "The six, #1363 first"
---

Question: what does the second drain cover?

Answer: I chose the six, #1363 first: #1363, #1364, #1362, #1352, #1342 and #1356. The agent recommended the same.
The order came from my words in chat: "lets drain the queue with bypass."

#1356 was skipped in this drain because it was conflicting.

Why: the six were ready and waiting only on main; #1363 goes first because the others build on main as it leaves.

Rejected: "The six plus #1365" adds a pull request that was not ready. "Only #1363" leaves five ready pull requests
waiting.

Reverse: record a new decision naming the scope of a later drain.
