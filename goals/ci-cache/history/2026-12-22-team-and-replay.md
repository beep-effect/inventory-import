---
type: History
title: The cache read token and the search for a workstation replay
description: The Worker refused the inventory read token for beep. The local and hosted summaries of PR 1014 show why remote proof hits alone do not identify a workstation write.
---

# The cache read token and the search for a workstation replay

## Team boundary

At 2026-12-22 00:51:50 UTC the orchestrator ran curl against
`https://beep-turbo-cache.beep-effect.workers.dev`. The orchestrator supplied the
read-only `ci-pr` credential through standard input and reported these results.

| GET request | Credential | HTTP status and response |
| --- | --- | --- |
| `/v8/artifacts/status?slug=inventory` | `ci-pr` | 200, `{"status":"enabled"}` |
| `/v8/artifacts/status?slug=beep` | `ci-pr` | 403, `{"error":{"code":"forbidden","message":"The credential does not authorize this team."}}` |
| `/v8/artifacts/status?slug=beep` | none | 401 |

This observation covers the read token only. For writes to `inventory`, the
[December 3 comparison](2026-12-03-acceptance-readings.md) matched misses on
[main](https://github.com/beep-effect/inventory-import/actions/runs/47061159701)
to remote hits on [#735](https://github.com/beep-effect/inventory-import/actions/runs/47064500912).
The check included 26 lint tasks, the Usage proof and verification, and three slow tests.

## Local and hosted results for PR 1014

I searched the retained Turbo summaries in the main checkout and its worktrees,
including T3 worktrees. I compared the revision and finish time of each successful
standard check with candidate pull requests. [#2202](2026-12-21-workstation-and-plan.md)
omitted proofs. The local run on #2230 finished at 20:53:03 UTC on December 21,
after its [CI run](https://github.com/beep-effect/inventory-import/actions/runs/50892577168)
started at 20:32:01. A query for CI runs at `ad0f53d27e` returned no match.
Local checks on merged main and December replays of November merges cannot
establish a write before the original pull request.

On December 4 the local standard check at `b1250a3693` finished at 02:07:28 UTC.
Turbo summary `3MzOhT5Gr4gePxXvNc3AjQgTG58` reported 679 successful tasks,
566 cached. Twelve cacheable tasks ran locally. The [CI run for #1014](https://github.com/beep-effect/inventory-import/actions/runs/47249244563)
started at 02:08:24 UTC and tested the merge `80391ec455`.

I joined the two sides by task ID. All twelve local misses had different hashes
on the merge. The [laws](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798011370)
account for six. The other six were tests for
[infra, app, Catalog host and model app](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15797371078),
[the CLI](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798151370)
and [Catalog web](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15798731053).

Both [proofs](https://github.com/beep-effect/inventory-import/actions/runs/47249244563/artifacts/15797885498)
were remote hits. Usage kept hash `7ec0b93047b09e22`. Catalog changed from
`d067376e4ed3404b` to `46414368f7e13b2e`. Both were already hits locally.
This run leaves the workstation write unverified.
