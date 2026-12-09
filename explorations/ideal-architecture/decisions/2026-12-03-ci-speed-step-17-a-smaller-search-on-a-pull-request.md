---
type: Decision
title: "ci-speed step 17: a smaller search of the catalog's model on a pull request, the full search on main and nightly"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model"
---

Answered 2026-12-03, by dialog with the orchestrator: I chose the first option, a smaller search on a pull request
and the full search on main and every night; the agent recommended the same. Build it, and measure the pull
request's search instead of the estimate.

Amended 2026-12-03, by dialog with the orchestrator, after the measurement: I chose to merge the cut that was
measured, one instance of each aggregate on a pull request; the agent recommended the same. The cut the question
named could not be made. Each variant ran alone on one workstation core
(`goals/ci-speed/history/2026-12-03-search-on-pr.md`): a depth of two leaves five commands never reached, no walks
leave the take-back and the reopening never reached, the history runs and the delivery faults cost almost nothing,
and about 315 s does not move with the search's size (68 sequences took 316 s). One instance instead of two took
429 s against 682 to 709 s, with every rule still proved, held and reached. So a pull request keeps depth three, the
200 walks, the history runs, the faults, the lock and the rules required proved, and stops searching the sequences
that address two imports, two rows or two groups at once, where the nine invariants over every instance could break
across instances; main's push and every night still search them, so such a fault shows as main red after the
merge. Expected on CI about 400 s against the 676 s median, not the 1 to 2 minutes estimated below; the hosted
reading is in the history file.

[ci-speed](../../../goals/ci-speed/SPEC.md) asks for the proofs in at most 7.5 minutes and a median pull-request
run of 420 s. The search of the catalog's model (`packages/catalog/domain/test/Catalog.verify.test.ts`, one test)
took 515 to 1,005 s on the 2026-12-03 runs that ran it (median about 676 s over eight); 172 to 322 s up to
2026-11-29. Step 13's `belowSize` brought the proofs back (35 s), not the search: every proof again, every sequence
of up to three commands, and 200 longer walks, which grow with each command the model gains. The shared cache
replays it in about 30 s on a run that does not change what it reads, so it costs this only on a change that
reaches the catalog's model, its kit or `@beep/schema`. It cannot be split without changing what it searches.

The agent recommends the first option.

1. **A smaller search on a pull request, the full search on main and every night** (recommended). It extends
   decision 8 of 2026-11-26 ("fewer property runs on a pull request, today's counts nightly, the variable hashed")
   to the search. The proofs stay whole on every pull request. Estimated at 1 to 2 minutes on a pull request, not
   measured. What a pull request stops searching (the deepest sequences and most of the long walks) is still
   searched on main and nightly, so a fault found only there shows after the merge, as main red.
2. **Verify spreads its search over the runner's workers**: a change to `@alchemy.run/domain` upstream, pinned
   again here. Nothing weakened; about 200 to 250 s estimated, later.
3. **Keep the search and move or exempt the acceptance** for changes that reach the catalog's model: 9 to 17
   minutes on those, growing.
4. **The whole search on a pull request, outside the required gate**: no time on the required path, but a pull
   request can merge before its search ends, and a failure then turns main red.
