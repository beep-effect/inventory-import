---
type: Decision
title: "A pull request runs the full search of the catalog's model, so an untouched model replays from the cache"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Run the full search"
  - "Keep the short search"
recommended: "Run the full search"
answer: "Run the full search"
decides: goals/ci-plan#4
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-03-ci-speed-step-17-a-smaller-search-on-a-pull-request"
---

Answered 2026-12-09 by the orchestrating session, to which Benjamin delegated the night's decisions: "Run the full
search", the option the build lane and the session that owns this goal both recommended.

Since 2026-12-03 a pull request sets `PROPERTY_RUNS=short` for the search of the catalog's model, and the variable
is part of the search's cache key. Only a merge group and a push write the shared cache, and they leave the variable
unset. So a pull request's search never finds a kept result: it runs on every pull request, whether or not the
change reaches the model. The build lane read about 730 s for it on a pull request against about 770 s for the full
search, a saving of about 40 s. These times are the lane's reading of hosted logs and were not checked
independently; they are measured again after the change lands. The 2026-12-03 decision expected about 400 s from a
measurement on one workstation core; the hosted reading does not show that saving.

What was chosen: a pull request leaves `PROPERTY_RUNS` unset for the search. A pull request that does not reach the
model replays the merge group's result in seconds. One that does reach it runs the full search, about 40 s more
than today, and a fault only the full search finds shows on the pull request instead of on `main` after the merge.

Not chosen: **Keep the short search.** Every pull request would go on running the search for about 12 minutes.

The rest of the 2026-12-03 decision is replaced with it: there is no smaller search on a pull request any more. The
full search on `main` and every night stays as it was.
