---
type: Decision
title: "Old saved progress keeps all but its decisions"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Keep it, drop only decisions"
  - "Drop the whole record"
recommended: "Keep it, drop only decisions"
answer: "Keep it, drop only decisions"
decides: goals/alchemy-domain-uptake#3
---

# Old saved progress keeps all but its decisions

**Question.** Saved progress version 2 (web-20) stops keeping the review's decisions and undo history in the browser,
since the server holds them: the decisions come from `ImportReview` and the person's steps from `MySteps`. A browser
that still holds a version 1 record from before the change: is the whole record dropped, or read with only its stored
decisions left out? It touches one record per person and import screen, once, on the first visit after the deploy.
Dropped whole, an upload stopped before the server had the file no longer offers Continue, and fix groups the person
unticked come back ticked.

**Answer.** The orchestrator, to whom Benjamin delegated the decisions while he is away, chose the recommendation. A
version 1 record is read as version 2 with its `review` left out: the step, the chosen file, the unticked fix groups,
the decided and needed counts and the time it was saved are kept. The person loses nothing, since the decisions and
their undo history are read from the server.
