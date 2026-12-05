---
type: Decision
title: "The two rewrites start as soon as the brief and goals are written"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Start goals 1 and 2 at once"
  - "Start goal 1 only"
  - "Show me the brief first"
recommended: "Start goals 1 and 2 at once"
answer: "Start goals 1 and 2 at once"
---

# The two rewrites start as soon as the brief and goals are written

## Question

Once the brief and the goals are written, may the first goals start without another ask?

## Answer

Benjamin chose; the agent recommended the same. `onepassword-write-route` and `standing-authority` start at once, run
by GPT-6.2 Sol agents on medium effort, one a repository and one for the home directory, each opening its own pull
request and merging through the gate when green. He reads the brief afterwards and supersedes any part he would
change. The other three goals are seeded and wait for his word.

## Rationale

The rewrites are what stops agents planning steps for him; the sooner they land the fewer new plans carry the old
rule. Rejected: the 1Password rewrite alone, and the brief shown first.

## How to reverse

Stop the lanes; a rewrite already merged is reverted by a pull request.
