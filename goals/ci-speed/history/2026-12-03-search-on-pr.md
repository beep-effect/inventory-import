---
type: History
title: "ci-speed step 17: a smaller search of the catalog's model on a pull request"
description: "Where the search of the catalog's model spends its time, the one-instance cut a pull request runs, and its first hosted time."
date: 2026-12-03
---

# Step 17, a smaller search on a pull request

Benjamin chose on 2026-12-03 a smaller search of the catalog's model on a pull request and the full search on main
and every night
([decision](../../../explorations/ideal-architecture/decisions/2026-12-03-ci-speed-step-17-a-smaller-search-on-a-pull-request.md)).
The search (`packages/catalog/domain/test/Catalog.verify.test.ts`, one test) took 515 to 1,005 s on the hosted runs
of 2026-12-03 that ran it (median about 676 s over eight: 47061159701, 47061870287, 47062789704, 47064500912,
47064778550, 47064793843, 47065469646, 47068189725; 47067962777 took 1,005 s).

## Where its time is

Each variant run alone on one pinned core of the workstation, with `CI=true`, `VITEST_MAX_WORKERS=1`, through
temporary knobs that were not committed:

| Variant | Time | Sequences | Passes |
| --- | ---: | ---: | --- |
| As on main: depth 3, two instances, 200 walks, 2,000 history runs, both delivery faults | 682 to 709 s | 82,701 | yes |
| No walks | 663 s | | no: the take-back and the reopening never reached |
| No history runs | 688 s | | yes |
| Neither | 678 s | | no, as without walks |
| Depth 2 | 399 s | 10,149 | no: five commands never reached |
| Depth 1 | 399 s | 9,121 | no: eight never reached |
| No delivery faults | 670 s | 82,701 | yes |
| **One instance of each aggregate** | **429 s** | 37,787 | **yes** |
| Depth 1, no walks, no history runs, no faults, one instance | 316 s | 68 | no |

About 315 s does not move with the search's size: 68 sequences took 316 s. Of the rest, the depth and the number of
instances are what count, and only the instances can come down with every rule still proved, held and reached.

## What a pull request runs

On a pull request the model job's search part alone sets `PROPERTY_RUNS=short` (ci.yml), the search's turbo hash
names it (`packages/catalog/domain/turbo.json`), and the test then addresses one instance of each aggregate instead
of two. The depth (3), the walks (200), the history runs, the faults, the lock and `require.proved` are unchanged.
What a pull request no longer searches: sequences that address two imports, two rows or two groups at once, where
the nine invariants over every instance could break across instances. Main's push and the nightly leave the variable
unset and search them, so such a fault shows after the merge, as main red.

The estimate given with the question, 1 to 2 minutes, was wrong: the fixed 315 s was not known then. Expected on
the hosted runner: about 60 % of today's time, so about 400 s against 676. The hosted reading follows below once the
pull request's run has it.

## Seen on CI

#784's own run, 47079543810, the first with `PROPERTY_RUNS=short` set for the search: "A smaller search on a pull
request" ran, and the job "The search of the model" took 332 s, `@inventory/catalog-domain#verify` 299 s (turbo's
summary, a miss) and `@inventory/usage-domain#verify` 31 s beside it, against a median of about 676 s for the job
on the eight runs of 2026-12-03 before it. Better than the 400 s expected. Benjamin merged #784 (6463c44a) at
09:52; the run went red afterwards on "The root laws", on `docs:check` lines of two other goals' plans
(alchemy-domain-uptake, ci-cache), none of this change's files.
