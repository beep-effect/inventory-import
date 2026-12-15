---
type: History
title: "check-relevance step 0, the three-day before baseline"
description: "Baseline CI relevance readings across 2026-12-02, 2026-12-06, and 2026-12-09 per the three-whole-days decision, ranked causes across 205 merged pull requests, and the comparison with report 05 on #1436 and #1438."
---

# Step 0 baseline: three whole days before relevance changes

Read on 2026-12-15 from `check-relevance/step-0-before-baseline` (after `goals/check-selection` steps 4 and 5 landed on `main`) using `bun run beep ci relevance`. Per Benjamin's decision of 2026-12-09,
[the "before" reading is three whole days](../../../explorations/check-selection/decisions/2026-12-09-the-before-reading-is-three-whole-days.md),
the baseline reads 2, 6, and 9 December 2026 in full (`--budget 2600` on 9 December). The 3-day total holds `205` merged pull requests (up from the mid-day `~173` estimate on 9 December once later merges that day were included).

## Three-day summary

| Window (UTC) | Pull requests (`docs` / `code`) | `PR min` | `Queue min` | `Push min` | Billed (`cancelled`, `planning`) | Whole tree | Irrelevant (`%`, vs `10%` line) | Documents (`median` / `p90`, vs `5` min) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `2026-12-02` | `56` (`7` / `49`) | `3,041` | `0` | `2,218` | `5,259` (`78`, `0`) | `2.3` | `2,224.0` (`42.3%`, over) | `30` / `97` (over) |
| `2026-12-06` | `23` (`11` / `12`) | `3,731` | `3,338` | `625` | `7,694` (`2,448`, `0`) | `509.2` | `3,395.1` (`44.1%`, over) | `184` / `237` (over) |
| `2026-12-09` | `126` (`44` / `82`) | `22,804` | `14,741` | `4,113` | `41,658` (`6,810`, `398`) | `2,049.4` | `17,831.3` (`42.8%`, over) | `152` / `234` (over) |
| **Combined (3 days)** | **`205` (`62` / `143`)** | **`29,576`** | **`18,079`** | **`6,956`** | **`54,611` (`9,336`, `398`)** | **`2,560.9`** | **`23,450.4` (`42.9%`, over)** | **`152` / `234` (over)** |

`Whole tree` accounts for `2,560.9` min (`4.7%` of billed minutes) and is counted as reached. For `62` combined documents-only pull requests, nearest-rank percentiles give a median of `152` billed minutes and `p90` of `234` billed minutes, more than `30` times the `5`-minute target. Total irrelevant share is `42.9%`, more than four times the `10%` target line.

## Ranked causes

| Rank | Cause | `2026-12-02` | `2026-12-06` | `2026-12-09` | Combined min | Share of irrelevant | Share of billed |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `a job the change did not reach` | `551.0` | `1,809.0` | `7,141.0` | `9,501.0` | `40.5%` | `17.4%` |
| 2 | `no cache result` | `1,615.7` | `783.7` | `6,602.5` | `9,001.9` | `38.4%` | `16.5%` |
| 3 | `a forced run` | `0.0` | `613.1` | `3,354.9` | `3,968.0` | `16.9%` | `7.3%` |
| 4 | `task inputs wider than the change` | `57.3` | `189.3` | `732.9` | `979.5` | `4.2%` | `1.8%` |
| — | **Total irrelevant** | **`2,224.0`** | **`3,395.1`** | **`17,831.3`** | **`23,450.4`** | **`100.0%`** | **`42.9%`** |

Note on `2026-12-09` local run section: `ci relevance` also read `161` local runs in that day's window (`6` judged, `0` task min kept; `139` runs without kept `.turbo/runs` summaries in removed worktrees). One-week local `ci relevance --local` evidence lives in the Step 1 history.

## Comparison with report 05 on `#1436` and `#1438`

[Report 05](../../../explorations/check-selection/research/05-what-twenty-merged-pull-requests-ran.md) measured `#1436` and `#1438` on 2026-12-09 across single-commit `pull_request` and `merge_group` snapshots. Both appear inside the `2026-12-09` `ci relevance` table:

| Pull request | Source | `PR min` | `Queue min` | `Push min` | Billed | Reached / unreached summary |
| --- | --- | --- | --- | --- | --- | --- |
| `#1436` (`documents`, 1 file) | Report 05 | `21` | `79` | not read | `100` (`PR` + `Queue`) | `15` PR jobs; root & doc laws only reached (~`7` min work in PR) |
| `#1436` (`documents`, 1 file) | `ci relevance` | `21` | `79` | `37` | `137` | `Jobs not reached: 99`, `Tasks not reached: 17.8`, `Whole tree: 13.6`, `85.3%` irrelevant |
| `#1438` (`code`, `.oxlintrc.json` + 1 doc) | Report 05 | `46` | — | not read | `46` (`PR` only) | `15` PR jobs; unknown root file runs every job (`search` `12.5` min, `package checks` `6.3` min) |
| `#1438` (`code`, 2 files) | `ci relevance` | `44` | `114` | `33` | `191` | `Jobs not reached: 0`, `Tasks not reached: 119.5`, `Whole tree: 11`, `62.6%` irrelevant (`11` jobs without kept times) |

- **`#1436` agrees on `PR min` (`21`) and `Queue min` (`79`).** The `37`-minute difference in total billed minutes (`137` vs `100`) is the post-merge `push` to `main`, which Report 05 explicitly omitted ("Not read: the push to `main` after each merge").
- **`#1438` agrees on why every job was reached (`Jobs not reached: 0`),** because `.oxlintrc.json` is an unknown root path (`step 2` not yet built), while `119.5` of `191` billed minutes (`62.6%`) are `Tasks not reached` (Turbo's kept times show search/tests/proofs did not need `.oxlintrc.json`). The `2`-minute `PR min` difference (`44` vs `46` in Report 05) comes from which workflows each included: `ci relevance` sums `ci.yml` jobs alone, including the two `1`-minute aggregate gate jobs (`Check, test and build` `5 s` + `Proofs and search of the model` `3 s`), whereas Report 05 omitted those two aggregate gate jobs (`-2` min) and added `Deploy / Preview` (`2` min) and `Fallow / Fallow audit` (`2` min) before Step 4 moved them into `ci.yml` (`44 - 2 + 4 = 46`).
