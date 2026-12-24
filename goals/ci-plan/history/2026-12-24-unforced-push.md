---
type: History
title: "What replayed on the first main push after #2348"
description: "The forced merge group cost 158 job-minutes. Its push cost 71. Every cacheable law replayed, but seven law jobs still billed 28 minutes."
---

# What replayed on the first main push after #2348

[The forced merge group](https://github.com/beep-effect/inventory-import/actions/runs/51622180845)
and [the unforced push](https://github.com/beep-effect/inventory-import/actions/runs/51624058729)
both ran at `bc66be3388`. The push was green from 16:23:24 to 16:31:27 UTC on December 24.
Its 483 seconds include scheduling and dependencies. The eight-minute criterion in the
[specification](../SPEC.md) measures each job's work at p95 over a week. The longest job here
took 328 seconds. The group had a 513-second app slow shard and a 481-second CLI and catalog job.

## The seven law jobs

The logs distinguish a bypass from a cache miss. The uploaded Turbo summaries give task durations
and mark both as MISS. Each of the 315 invocations common to the group and push had the same task
hash in both. The group forced them all. The summaries show 289 remote hits and 26 bypasses on the push.
A separate comparison with the last passing push added four hits and 20 bypasses. Across both steps that is
**293 hits in 339 invocations, 46 bypasses and zero cacheable misses**. There was no first-run
penalty from the new inputs on this push. The logs establish matching hashes and hits, but cannot
identify which writer populated an entry.

| Job and push log | Wall seconds | Push minutes | Group minutes | Hits / invocations | What executed on the push besides patch installation |
| --- | ---: | ---: | ---: | ---: | --- |
| [Companion links](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284906) | 328 | 6 | 6 | 0 / 2 | `companion-links:check` rebuilt the declaration and destination index in 269.8 s |
| [Configs](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284822) | 297 | 5 | 6 | 0 / 2 | `configs:check` took 251.7 s, including coverage of Git-visible files against compiler projects |
| [Documentation](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284993) | 283 | 5 | 8 | 240 / 243 | `doc-workspace-inputs` prepared fingerprints in 194.4 s and `doc-ledgers:check` read findings in 0.7 s |
| [Root](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284961) | 275 | 5 | 7 | 38 / 51 and 4 / 24 | The ordinary pass took 79.3 s. Comparing ledgers against `643fe156f7` took 132.9 s |
| [Promises and ledgers](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284871) | 141 | 3 | 7 | 1 / 3 | `ledger-laws:check` read the base-dependent ledgers in 95.8 s. Promises replayed |
| [Schemas](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284873) | 115 | 2 | 7 | 7 / 9 | `logging-privacy:check` ran for 62.6 s. The separate schema operations phase replayed |
| [Shared parse and scratchpad](https://github.com/beep-effect/inventory-import/actions/runs/51624058729/job/159567284876) | 66 | 2 | 7 | 3 / 5 | `scratch:check` inspected the installed tree in 2.1 s. Shared laws, scratch tests and scratch lint replayed |

Each job ran `patches:installed` uncached. Root ran it twice. The first root pass also ran
`alchemy`, `direction-classes`, `docs`, `internals`, `locale-format`, `manifests`, `patches`,
`plural-helpers`, `private-paths`, `schema-messages`, `switch` and `tracked-ignored` (all `:check`).
The slowest, internals at 70.2 s, switch at 66.1 s and manifests at 65.0 s, overlapped. Adding
their durations would overstate savings.

The second root invocation has its own log totals and no uploaded timing summary. It replayed
`silenced`, `promises`, `decision-pointers` and `provenance`. It ran `assertions`, `atom-builds`,
`atom-names`, `block-files`, `component-names`, `defaults`, `diagnostics`, `event-props`,
`fast-refresh`, `module-folders`, `or-die`, `pattern-keys`, `props-types`, `readonly`, `unchecked`,
`unions`, `unrun-examples`, `waits` and `words`. Comparing with the last green base protects
against increases hidden by a failed intervening push.

All the bypasses above have caching disabled. An unchanged unforced repeat with the same steps
and entries still available should replay the same 293 invocations. None of the bypasses would
become a hit. In particular, the push replayed these hashes from the new input definitions.

| Task | Hash |
| --- | --- |
| shared-laws:check | `b3f59982a4d53216` |
| tags:check | `08bbf330a31fb423` |
| fallow-projects:check | `ab805b0fdec52e7a` |
| lockfile:check | `c46555cff48b7c2f` |
| patches:prove | `73e269f08d974d74` |
| keys:check | `4d3619effbf2cebc` |
| conflict-markers:check | `4577f0be20f999d8` |

## The next main push

[Run 51625548748](https://github.com/beep-effect/inventory-import/actions/runs/51625548748)
at `c6fc4996bb` still had jobs in progress at the single job-list reading at 16:40:15 UTC.
No partial totals enter this comparison. It changed the transport fixture, test and documentation,
so it can test replay across commits even though it is not a repeat of identical inputs.

## Cost of this pair

The census counts each started and completed job separately, rounding positive elapsed seconds
up to a whole minute. Skipped jobs count zero. Neither run had cancellations. These numbers use
the jobs API timestamps, including setup and teardown, and exclude time waiting for a runner.

| Event | Jobs billed | Skipped | Laws | Other | Job-minutes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Merge group | 31 | 5 | 48 | 110 | 158 |
| Main push | 30 | 6 | 28 | 43 | 71 |
| Pair | 61 | 11 | 76 | 153 | 229 |

The group alone exceeded the [89.6 target](../../check-selection/PLAN.md) by 68.4 minutes.
This pair excludes pull request attempts, cancelled work and scheduled runs. It cannot be used as a
rate or subtracted from the [December 16–24 census](../../check-selection/history/2026-12-24-step-6-before-ci-changes.md)
to claim savings. That census counted 158,038 job-minutes over 328 merges, or **481.8 per merge**.
The 87-minute difference between group and push compares different workloads. It does not isolate
the effect of #2348.

## Where to look next

These are ranked sensitivity estimates in billed minutes per merge. Only the first uses the
historical mix. The others assume one group and push like the pair above, with no credit for
pull request runs. Savings overlap and depend on where the next minute boundary falls.

1. **Batch corrections before pushing. About 40.6 minutes if one quarter of cancelled PR work is avoided.**
   The census billed 53,212 minutes on cancelled PR runs, or 162.2 per merge. Collect independent
   failures into one correction when possible. Preserve immediate feedback for the first push and
   urgent fixes. Waiting for every last job could increase time to correction. Even removing all
   61,100 cancelled minutes across events leaves 295.5 per merge.
2. **Reduce repeated checkout and install work. About 10 minutes if each setup saves 10 seconds.**
   Checkout and frozen installation took 1,089 seconds across 29 group jobs and 1,000 across 28
   push jobs. Subtracting ten seconds per such job and rounding again saves six and four minutes.
   Five seconds saves three and two. Start with installation reuse and measure restore overhead.
   Preserve the exact lockfile, tool versions and patch validation. A shallow checkout can hide
   merge bases and invalidate the plan or ledger comparisons.
3. **Separate compiler work from the live Git inventory. About 4 minutes if compiler work can replay on the push.**
   Configs took 297 seconds including 251.7 seconds in the task. Replacing that task with a live
   inventory and replay taking at most 14 seconds would leave a one-minute job. Prove that every
   Git-visible input, project reference and installed type remains covered. This depends on
   `ci-cache/same-hash-everywhere` for any CLI Turbo input change.
4. **Share setup on three pairs of replay jobs. About 3 minutes on this push.**
   Fifteen push jobs replayed every cacheable Turbo task and ran only patch installation inside
   Turbo, yet cost 23 minutes. Keep every step outside Turbo, including the site's 26-second
   static reference check. Pair model search with drivers, model proofs with the review region,
   and modeling with catalog screens. Subtract only the smaller of each pair's checkout, Node,
   Bun and install totals. Those pairs take 82, 77 and 80 seconds instead of three billed minutes
   each. Even their group job times summed to 365, 103 and 347 seconds before sharing setup.
   These are timing examples. Preserve both distinct gate outcomes, permissions and isolation.
   Reject any pairing that cannot route failures independently or risks a cold job over eight minutes.
5. **Reuse documentation inputs and companion facts. About 3 minutes on the push at half the two task times.**
   Cutting 135 seconds from companion links and 97 seconds from documentation leaves 193 and
   186 seconds respectively, or four minutes each. That saves three minutes after rounding.
   A fourth needs either job to reach 180 seconds. Preserve re-exports, changed
   destinations and compiler inputs. Reusing stale declarations can hide a broken link. Coordinate
   with `ci-cache/same-hash-everywhere` before changing the extractor or CLI Turbo inputs.
6. **Reuse current-tree findings across ledger comparisons. Up to 2 minutes on this push.**
   Eliminating all 133 seconds would take root from 275 to 142 seconds, or five minutes to three.
   Keep the live comparison against the last passing push even when several commits intervene.
   A cache key that omits the base cannot establish that a ledger shrank.

No change to a law hash would have eliminated a cacheable miss on this push. The forced group
and both browser journeys still matter even with perfect replay. The two journeys cost five minutes
each on each event. Keep their coverage and measure their setup separately before changing them.
No estimate above establishes a path to 89.6 with the current mix. Start the seven-day reading
only after both the cache branch and the relevance series land and CI is stable.

## Time from a pull request push to both gates

**The four recent code answers met both timing thresholds as a sample. The two green runs
alone missed the median. No documents-only pull request ran with the new inputs.** The cache
branch alone gives no evidence of a three-minute documents median or a ten-minute green code median.

I used the saved December 16–24 job records, joined to the workflow listings and pull request
lifetimes, with final changed paths classified by the repository's document rule. This reproduces
the [earlier census](../../check-selection/history/2026-12-24-step-6-before-ci-changes.md)
counts and both total percentiles. I included first attempts that answered both required names
with success or failure and excluded cancellations. The newer cohort starts with the first
push of #2348 and ends with #2349. The latter branched from `643fe156f7`, before #2348 landed.
The newer cohort therefore contains three runs with the proposed inputs and one contemporary
control. The three #2348 runs alone give a median of 585 seconds and a p90 of 669.
No PR had yet started from the merged #2348 base at the listing.

Each cell is **median / p90 in seconds**, nearest rank. Follow the gate that completed last
back through its last finishing prerequisite. Count that job's running time, or zero when the
plan fed the gate directly. A longer job that finished earlier does not determine the answer.
Runner wait sums creation to start on that path, including push to plan start. Dispatch covers
the remaining transitions between jobs. The summary is the later gate's own execution. The
other gate can finish in parallel. Percentiles of parts do not add to percentiles of totals.

| Cohort | Answers | Runner wait | Dispatch | Plan and first stage | Last job | Summary | Both gates |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| December 16–24 code | 400 | 83 / 1,641 | 0 / 1 | 106 / 119 | 990 / 1,332 | 3 / 5 | 1,338 / 2,966 |
| December 16–24 documents | 96 | 57 / 902 | 0 / 1 | 206 / 263 | 42 / 51 | 3 / 4 | 345 / 1,178 |
| December 24 code, #2348 and #2349 | 4 | 50 / 91 | 0 / 1 | 61 / 74 | 479 / 599 | 3 / 4 | 585 / 753 |
| December 24 earlier documents, before #2348 | 4 | 28 / 429 | 0 / 1 | 192 / 241 | 38 / 76 | 2 / 5 | 313 / 711 |

The four earlier documents runs were [2319](https://github.com/beep-effect/inventory-import/actions/runs/51516469385),
[2323](https://github.com/beep-effect/inventory-import/actions/runs/51530190687),
[2333](https://github.com/beep-effect/inventory-import/actions/runs/51556124983) and
[2336](https://github.com/beep-effect/inventory-import/actions/runs/51568423420). They straddle
a workflow change. Only #2336 already ran affected-domain verification in the plan and avoided
the two unrelated saved-caller suites. No timing improvement from #2348 is inferred from them.

| Code run | Wait plus dispatch | Plan | Last job | Summary | Both gates |
| --- | ---: | ---: | --- | ---: | ---: |
| [#2348 first](https://github.com/beep-effect/inventory-import/actions/runs/51611577400) | 48 | 74 | Site 425 | 4 | 551 |
| [#2348 second](https://github.com/beep-effect/inventory-import/actions/runs/51613857129) | 51 | 51 | Site 479 | 4 | 585 |
| [#2348 final](https://github.com/beep-effect/inventory-import/actions/runs/51615555424) | 79 | 68 | Promises and ledgers 519 | 3 | 669 |
| [#2349](https://github.com/beep-effect/inventory-import/actions/runs/51621473088) | 91 | 61 | Site 599 | 2 | 753 |

The first run failed similar-code review outside these two gates. The second failed required
checks. The two successful workflows took 669 and 753 seconds. For #2349 the run was created at
16:07:57 UTC, the later gate ended at 16:20:30 and the workflow updated at 16:20:31. That last
second accounts for the difference between 12m33s to both gates and 12m34s for the workflow.

### What determined the answer

The old code sample ended on documentation laws 331 times out of 400 (1,066 s median job time
when last), the plan directly 26 times, configs and schemas 14 (619 s), model search 13 (815 s),
the three longest root laws four, root laws and the site three each, scratch tests and CLI with
catalog two each, and CLI second set and app slow second half once each. Documents ended on
domain verification 89 times out of 96 (43 s median) and the plan directly seven times.

The recent code sample ended on the site three times and promises and ledgers once. Here are
the observed job ranges across the three #2348 runs, followed by the expectation for the
reviewed `ci-cache/same-hash-everywhere` snapshot `8bdd7d39ab`. These are planning ranges
for comparable inputs. There is no hosted timing for that snapshot in this sample.

| Job | #2348 seconds | With the cache branch |
| --- | ---: | --- |
| Site | 425–479 | Budget the same on a miss, up to 599 on #2349. No site input change in the snapshot |
| Promises and ledgers | 358–519 | Budget the same. Promises still loads full projects. With a promises hit and fresh ledgers, the main push took 141 s for this job |
| Documentation and companion links, now separate | 348–415 and 264–369 | Budget the slower parallel job. The extractor changes roots, but both the workspace preparation and link scan still execute |
| Configs and schemas, now separate | 302–425 and 283–330 | Configs still reads Git. Some schema tasks may replay on matching inputs. A warm schema job took 115 s on main |
| Model search | 50–54 | Four verification hits each time. No cold search estimate from this sample |
| Documents first stage | No observation | Budget the 154 s seen in #2336 until measured. Domain verification took one second inline |

### Why the site did not replay on #2349

The plan selected only the build and its patch prerequisite. The latter always runs. The
[site job](https://github.com/beep-effect/inventory-import/actions/runs/51621473088/job/159558835299)
missed on `859f93697e5cee64`. Comparing Turbo artifacts 17783840465 and the
[actual base run](https://github.com/beep-effect/inventory-import/actions/runs/51606107783)
shows exactly two differences among 9,184 build inputs. Both `Transport.slow.test.ts` and
`fixtures/Transport.fixture.ts` match the broad TypeScript glob in
[the site configuration](../../../apps/docs/turbo.json). The two Markdown edits did not enter
that difference. The previous build hash was `134c4d20645f7331`. The worker's 916-task
record contains the site's checks and tests but no `@inventory/docs#build` entry to prime it.
The build itself took 496.6 seconds and the separate reference test another 36.

The same two files changed the promises hash from `9d7c4a69548a5b4d` to `3b43273179dbb4f7`.
The worker had `cfbd21da34285e80` with 10,198 additional paths. The promises task took
429.5 seconds, overlapping the uncached 145.8-second ledger task. The cache branch deliberately
keeps full-project inputs here. A site hit alone would still have left #2349 at about 690 seconds
with the observed scheduling, because the combined job finished 681 seconds after the push and the gate
needed nine more seconds to start and finish.

### What would meet the time budgets

1. **Keep the present checks for code and measure the green paths separately.** The four answers
   already give 585 / 753 seconds against 600 / 1,200. The older p90 runner wait alone was
   1,641 seconds. No job optimization can guarantee the target if that contention returns.
   With all waiting removed and all jobs starting after the plan, the observed parallel work
   gives 534 / 664 seconds across the four runs, and 590 and 664 seconds on the two green runs.
   This is an optimistic schedule with the measured work held fixed.
2. **For a green #2349-shaped push at its observed wait, shorten both the site and promises.**
   To finish within 600 seconds the site needs at most 446 seconds and promises at most 393.
   Either alone leaves the other late. The best observed times were 425 and 358. Capping the two
   at 445 and 390 while keeping the other jobs, starts and summary delay fixed gives 599 seconds
   on #2349 and 624 on #2348 final. The nearest-rank median of those two is 599. This is a
   feasibility calculation, not a prediction that both best times will coincide. First measure a
   site build primed on the exact merge tree with the hosted environment and outputs. For promises,
   profile the compiler work and preserve project roots, ambient types and imports. Do not exclude
   tests by folder. Prove the input closure before depending on a hit. Coordinate any CLI input or
   extractor changes with the cache branch.
3. **For documents, keep inline verification and reduce dispatch delays.** On #2336, the plan took
   154 seconds including 103 seconds of root laws. The later gate ran for five seconds. The floor
   with this work is 159 seconds, leaving 21 seconds for all waits. The observed wait plus dispatch
   was 187 seconds. Neither a faster site nor promises changes this path. As a sensitivity check,
   substitute the observed one-second inline verification for the separate domain job and the two
   saved-caller suites only where the current planner proves them irrelevant. Holding other work
   fixed and capping path delays at 20 seconds gives 172, 165, 208 and 179 seconds in chronological
   order, a 172-second median. Only 23 of the older 96 document runs had delays that low. With
   the older 57-second median wait and a five-second gate, the plan budget falls to 118 seconds,
   36 below #2336. Measure the already-planned relevance changes and runner availability before
   promising either reduction. Keep both summaries and all applicable checks.

These scenarios identify the work and queue budgets. They do not demonstrate a sustained
three-minute documents median or justify removing a check. The seven-day reading still waits
for the cache and relevance changes.
