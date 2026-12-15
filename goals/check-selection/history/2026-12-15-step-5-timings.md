---
type: History
title: "check-selection step 5, local first-stage timings on DankStation"
description: "Pre-push hook and check:changed wall times recorded on DankStation after step 5, step 3c, and step 2 landed, compared against the pre-step-5 baseline."
---

# Step 5 timings: first-stage `check:changed` and pre-push hook

Recorded from DankStation's check log (`~/.cache/beep/check-records/DankStation.ndjson`) via `bun run beep check history` over 2026-12-14 22:00 UTC to 2026-12-15 08:02 UTC, after [step 5](2026-12-09-step-5-local-first-stage.md), [step 3c](2026-12-09-step-3c-laws-by-file.md), and [step 2](2026-12-10-step-2-laws-in-plan.md) were on `main`. Under the host compute hold (multiple lanes active concurrently on DankStation), existing post-step-5 runs from the host record were used instead of launching duplicate hook pushes.

## Before and after

Pre-step-5 numbers come from [step 5's note](2026-12-09-step-5-local-first-stage.md) (read 2026-12-09). Post-step-5 medians count finished `Passed` runs on DankStation in the window above.

| Command and change class | Before step 5 | Post-step-5 median (range, n) | Change |
| --- | --- | --- | --- |
| `check:changed`, documents | `13 min 49 s` overall median (`11 min 37 s` to `23 min 49 s`, 58 runs; 15 failed, 40 interrupted) | `41 s` (`19 s` to `1 min 5 s`, 12 runs) | first-stage laws alone, `62` tasks (`42`–`45` replayed) |
| `check:changed`, code | `13 min 49 s` overall median; `1 h 14 min 59 s` cold CLI run on `tbk-worker` | `7 min 42 s` (`3 min 27 s` to `8 min 29 s`, 5 runs; `3 min 27 s` to `6 min 27 s` on the 2 `core-version` runs with full task counts) | first-stage laws alone; tests, proofs and builds stay in CI |
| pre-push hook, documents | `1 h 25 min 47 s` (finished full hook push) | `1 min 12 s` (`58 s` to `3 min 31 s`, 8 runs; `58 s` to `1 min 16 s` across 6 warm runs) | single `CI root laws` step (`62` tasks, `43`–`48` replayed when warm) |
| pre-push hook, code | `1 h 25 min 47 s` | `6 min 52 s` (`4 min 51 s` to `8 min 2 s`, 4 runs; `4 min 51 s` uncontended) | two steps: `CI documentation laws` + `CI root laws` (`226`–`230` tasks) |

## Representative runs

### Pre-push hook (documents pushes)

| Run ID | Branch (paths) | Wall | CPU | Step and tasks (replayed) | Overlap |
| --- | --- | --- | --- | --- | --- |
| `mxo8uzko-yi4q23` | `app-history/seed` (2) | `58 s` | `171 s` | `CI root laws` `45 s`, `62` (`43`) | `0` |
| `mxodtxbq-wnp7ha` | `docs/jsdoc-interconnections` (11) | `1 min` | `181 s` | `CI root laws` `50 s`, `62` (`43`) | `0` |
| `mxo7xdsf-ukdkg4` | `goals/agent-routing-migration` (15) | `1 min 9 s` | `161 s` | `CI root laws` `56 s`, `62` (`48`) | `5` |
| `mxo7xcye-m5h17` | `close/onepassword-write-route` (3) | `1 min 10 s` | `183 s` | `CI root laws` `58 s`, `62` (`43`) | `5` |
| `mxo6wm85-jusv0q` | `close/doc-loop-and-ui-sdk-migration` (2) | `1 min 13 s` | `163 s` | `CI root laws` `1 min 3 s`, `62` (`48`) | `1` |
| `mxo84cfu-15ec0g` | `ui-sdk-migration/step-21-close` (3) | `1 min 16 s` | `193 s` | `CI root laws` `1 min 5 s`, `62` (`43`) | `2` |
| `mxo7353c-dfatx9` | `explore/boundaries-and-versioning` (4) | `2 min 52 s` | `538 s` | `CI root laws` `2 min 40 s`, `62` (`17`) | `4` |
| `mxo750g0-hagx66` | `close/standing-authority-step-2` (3) | `3 min 31 s` | `502 s` | `CI root laws` `3 min 22 s`, `62` (`17`) | `4` |

### Pre-push hook (code pushes)

| Run ID | Branch (paths) | Wall | CPU | Peak private | Steps and tasks (replayed) | Overlap |
| --- | --- | --- | --- | --- | --- | --- |
| `mxod9ffa-22iai6` | `refactor/core-version-string` (14) | `4 min 51 s` | `866 s` | `17.7 GiB` | `CI documentation laws` `1 min 49 s` (`151/148`), `CI root laws` `2 min 41 s` (`79/55`) | `0` |
| `mxocnl0z-nfcib5` | `refactor/core-version-string` (12) | `7 min 22 s` | `951 s` | `16.5 GiB` | `CI documentation laws` `3 min 8 s` (`151/148`), `CI root laws` `3 min 40 s` (`79/54`) | `2` (`5` overlap) |
| `mxo632nm-soblj3` | `example/identity-ontology-as-projection` (14) | `6 min 23 s` | `1,896 s` | `16.9 GiB` | `CI documentation laws` `1 min 53 s` (`147/69`), `CI root laws` `4 min 20 s` (`79/13`) | `0` |
| `mxo7p9pt-i50khi` | `example/stable-ontology-identifiers` (6) | `8 min 2 s` | `1,836 s` | `15.6 GiB` | `CI documentation laws` `1 min 59 s` (`147/69`), `CI root laws` `5 min 53 s` (`79/18`) | `5` (`8` overlap) |

### `bun run check:changed`

Every row below is a finished `Passed` run from DankStation's record.

| Run ID | Worktree (paths, class) | Wall | CPU | Peak private | Tasks (replayed) |
| --- | --- | --- | --- | --- | --- |
| `mxo71v4t-jhgc22` | `explore-boundaries-and--efe439c7a39b2f9f` (4, documents) | `19 s` | `95 s` | `2.4 GiB` | `62` (`45`) |
| `mxodsfuk-llub6i` | `jsdoc-interconnections` (11, documents) | `32 s` | `119 s` | `1.2 GiB` | `62` (`44`) |
| `mxoeypmv-3vcqhs` | `doc-link-inventory` (10, documents) | `39 s` | `154 s` | `2.0 GiB` | `62` (`43`) |
| `mxo8u05l-ded6i9` | `close-doc-loop-and-ui-s-0cc5021b16d9dd66` (2, documents) | `42 s` | `140 s` | `1.2 GiB` | `62` (`43`) |
| `mxocnc8k-cmmybe` | `grill-decisions-2026-12-15` (9, documents) | `1 min 5 s` | `168 s` | `1.7 GiB` | `62` (`43`) |
| `mxod4jqx-3q8y4t` | `core-version` (14, code) | `3 min 27 s` | `1,043 s` | `15.8 GiB` | `229` (`181`) |
| `mxocdn8t-sjp94x` | `core-version` (12, code) | `6 min 27 s` | `2,004 s` | `17.0 GiB` | `229` (`6`) |
| `mxo7es43-ncm0sn` | `inventory-import` (7, code) | `7 min 59 s` | `1,933 s` | `12.8 GiB` | counts omitted (2 turbo runs) |
| `mxo5sla7-yu3gq` | `inventory-import` (15, code) | `7 min 42 s` | `1,938 s` | `12.0 GiB` | `4` (`0`); 2nd run omitted |
| `mxo5i407-uo9gc5` | `inventory-import` (10, code) | `8 min 29 s` | `2,120 s` | `17.3 GiB` | `4` (`0`); 2nd run omitted |

The three `inventory-import` runs (`mxo7es43-ncm0sn`, `mxo5sla7-yu3gq`, `mxo5i407-uo9gc5`) executed both first-stage turbo invocations (`dual:check`, `ledger-laws:check`, `promises:check` and the remaining law checks) and finished `Passed`, while turbo omitted the `counts` summary on the second invocation (and on the first for `mxo7es43-ncm0sn`). Across all 5 `Passed` code runs the median is `7 min 42 s` (`3 min 27 s` to `8 min 29 s`; `3 min 27 s` to `6 min 27 s` for the 2 `core-version` runs with full task counts `229`).
