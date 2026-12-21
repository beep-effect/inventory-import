---
type: History
title: "check-relevance step 5: weekly relevance report and live rehearsal"
description: "Implemented nightly cache warming and weekly ci-relevance issue reporting in PR #1893, then rehearsed on main in run 49614578506 (saving ci-relevance-cache-49614578506 and opening issue #1921 naming the offending causes, jobs, and tasks)."
---

# Step 5 verification: weekly relevance report and live rehearsal

Implemented in [PR #1893](https://github.com/beep-effect/inventory-import/pull/1893) (merged into `main` as `d0ffe5b`) and rehearsed on `main` on 2026-12-15 to close [step 5](../PLAN.md):

## Decisions implemented

1. [`2026-12-09-a-weekly-report-and-an-issue-keep-the-line.md`](../../../explorations/check-selection/decisions/2026-12-09-a-weekly-report-and-an-issue-keep-the-line.md): Nightly CI evaluates the weekly report against the 10% irrelevant-share line and the 5-minute documents-only median line, opening or commenting on one `ci-relevance` issue naming the offending causes, jobs, and tasks without blocking merges.
2. [`2026-12-15-weekly-relevance-warms-cache-nightly.md`](../../../explorations/check-selection/decisions/2026-12-15-weekly-relevance-warms-cache-nightly.md): Each `03:17 UTC` nightly run warms `~/.cache/beep/ci-census` and `~/.cache/beep/ci-relevance` incrementally via `bun run beep ci relevance-weekly --budget 800`, storing progress in Actions cache across runs and opening or updating the `ci-relevance` issue on Mondays UTC or `workflow_dispatch` rehearsal (`rehearse_relevance=true`).

## Implementation summary (PR #1893)

- `packages/tooling/tool/cli/src/commands/Ci/Relevance.schema.ts` & `Relevance.rules.ts`: Added `NamedMinutes`, job and task irrelevant-minute attribution (`irrelevantJobs`, `irrelevantTasks`, `sumNamedMinutes`), `weeklyReportDayUtc`, `isReportDayUtc`, `exceedsRelevanceLine`, and `relevanceIssueBody`.
- `packages/tooling/tool/cli/src/commands/Ci/Relevance.task.ts` & `Relevance.command.ts`: Added `bun run beep ci relevance-weekly` (`--budget` default `800`, `--since`/`--until`/`RELEVANCE_SINCE`/`RELEVANCE_UNTIL`, `--emit`, `--rehearse`/`REHEARSE_RELEVANCE`, `--dry-run`, and `GITHUB_STEP_SUMMARY` output). Partial warm-cache runs exit `0` so the nightly cache completes ahead of Monday UTC.
- `.github/workflows/ci.yml`: Added `workflow_dispatch` inputs (`rehearse_relevance`, `relevance_since`, `relevance_until`) and the advisory `relevance` (`Weekly CI relevance`) job using `actions/cache/restore@v6` and `actions/cache/save@v6` with `XDG_CACHE_HOME: ""` and `continue-on-error: true`. The `relevance` job stays outside `night.needs` and therefore never blocks `bun run beep pr merge`.

## Live rehearsal on `main` (`d0ffe5b0a56a6a64603ec45c35484c0f9b37b439`)

Triggered on 2026-12-15 against `main` (`d0ffe5b0a56a6a64603ec45c35484c0f9b37b439`) over a 20-minute window containing pre-#1863 merged pull requests so the report exceeded both lines on purpose within a single `--budget 800` cold-cache run:

```bash
gh workflow run ci.yml --ref main \
  -f rehearse_relevance=true \
  -f relevance_since=2026-12-15T14:55:00Z \
  -f relevance_until=2026-12-15T15:15:00Z
```

- **Workflow run:** [49614578506](https://github.com/beep-effect/inventory-import/actions/runs/49614578506)
- **Job `Weekly CI relevance`:** [152792880000](https://github.com/beep-effect/inventory-import/actions/runs/49614578506/job/152792880000) (`success`, `2026-12-15T18:29:40Z`–`2026-12-15T18:33:14Z`; `Warm the relevance cache and check the weekly line` completed in `3m04s`)
- **API & cache stats:** `280` GitHub REST calls made (`0` runs from cache on cold start, `17` kept turbo times runs downloaded, `4,763` of `5,000` core quota remaining); `actions/cache/save@v6` saved `ci-relevance-cache-49614578506` (cache ID `12185565587`, `205,002` bytes / `200.19 KiB`)
- **Opened issue:** [#1921](https://github.com/beep-effect/inventory-import/issues/1921) (label `ci-relevance`, title `Weekly CI relevance exceeded the line`), closed after verifying the rehearsal output and cache save so future Monday breaches open fresh
- **Non-blocking verification:** `relevance` runs independently of `night` with `continue-on-error: true`, confirming it cannot fail `night` or hold the merge gate

### Rehearsal window findings (`2026-12-15T14:55:00Z` to `2026-12-15T15:15:00Z`)

- **Pull requests merged (`7`):** `#1855` (`documents`), `#1864` (`code`), `#1866` (`documents`), `#1867` (`code`), `#1868` (`code`), `#1871` (`code`), `#1873` (`code`)
- **Share irrelevant:** `52.5%` (`1258.5` / `2,396` billed min, `884` in cancelled runs) against the `10%` line (`over the line`)
- **Documents-only (`2` PRs):** median `289` min, p90 `313` min against the `5`-minute line (`over the line`)
- **Whole-tree laws & planning:** `77.1` whole-tree min; `42` planning job min
- **Causes ranked:** `a job the change did not reach` (`880` min), `a forced run` (`231.2` min), `no cache result` (`147.3` min), `task inputs wider than the change` (`0` min)
- **Top offending jobs named (`23` total, top `15` printed in issue):** `Check, test and build of the documentation site` (`115` min), `Check, test and build (all but the two longest)` (`99.3` min), `The documentation laws` (`95.2` min), `The app's slow tests, the second half` (`95` min), `Two reviewers on one draft` (`85` min)
- **Top offending tasks named (`678` total, top `15` printed in issue):** `@inventory/docs#build` (`55.7` min), `@beep/repo-cli#doc-workspace-inputs` (`46.2` min), `@inventory/app#test:slow` (`40.5` min)

See [PLAN.md](../PLAN.md) and [SPEC.md](../SPEC.md).

The [December 21 cache save](2026-12-21-cache-save.md) shows what the nightly workflow retained after a timeout.
