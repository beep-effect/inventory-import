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
