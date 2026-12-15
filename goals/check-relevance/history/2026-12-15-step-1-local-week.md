---
type: History
title: "check-relevance step 1, one week of local runs and kept changed paths"
description: "Verification of bun run beep check history --paths on recorded runs and one week of local runs read via bun run beep ci relevance --local."
---

# Step 1 verification: changed paths in `check history` and a week of local runs

Read on 2026-12-15 from DankStation (`~/.cache/beep/check-records/DankStation.ndjson`) using [step 1](2026-12-09-step-1-local-runs.md)'s commands, with zero calls to GitHub.

## Changed paths in `check history`

`bun run beep check history --paths <id>` prints every path recorded for post-step-1 `check:changed` runs:

- **Code `check:changed` (`mxocdn8t-sjp94x`, `12` paths):** `bun.lock`, `goals/knowledge-substrate-ports/decisions/2026-12-15-core-detector-versions.md`, `packages/foundation/modeling/epistemics/package.json`, `packages/foundation/modeling/epistemics/src/Contradiction/ContradictionModel.ts`, `packages/foundation/modeling/epistemics/test/Factories.test.ts`, `packages/foundation/modeling/schema/package.json`, `packages/foundation/modeling/schema/src/SemanticVersion.ts`, `packages/foundation/modeling/schema/vendor.json`, `packages/foundation/modeling/semver/src/SemVer.ts`, `packages/foundation/modeling/semver/test/SemVer.test.ts`, `packages/tooling/tool/cli/src/commands/Vendor/VendorSubset.data.ts`, and `packages/tooling/tool/cli/src/commands/Vendor/identity-edits.json`.
- **Documents `check:changed` (`mxocnc8k-cmmybe`, `9` paths):** `explorations/architectural-boundaries/README.md`, three decision files under `explorations/architectural-boundaries/decisions/`, `explorations/versioning/README.md`, and four decision files under `explorations/versioning/decisions/`.

## One week of local runs (`2026-12-08T00:00:00Z` to `2026-12-15T07:00:00Z`)

`bun run beep ci relevance --local --since 2026-12-08T00:00:00Z --until 2026-12-15T07:00:00Z` scanned `379` finished runs (`311` with a turbo run noted):

| Bucket | Runs | Task min | Notes |
| --- | --- | --- | --- |
| Judged | `135` | `72.6` | Not reached: `11.5` min (`15.8%`, no line set). Whole tree: `7.5` min |
| Paths not all kept | `1` | `8.1` | Counted apart (`mxgwf9l4-rgc3ch`, `412, not all kept`) |
| Paths not recorded | `100` | `0.0` | Written before records kept paths, or ended before reading them |
| Whole tree before branch-path keeping | `85` | `0.0` | Recorded before whole-tree runs kept branch paths |

Local task minutes not reached (`11.5` min total after rounding each cause separately):

- `task inputs wider than the change`: `9.1` min
- `no cache result`: `2.3` min
- `a forced run`: `0.0` min

`305` runs lacked `.turbo/runs` summaries in removed worktrees (`2` stopped while turbo ran, with incomplete summaries); `58` pushes had their turbo runs counted in their steps, and `10` runs had not ended.

### Sample judged runs with kept turbo summaries

| Run | Kind | Worktree | Paths | Wall min | Task min | Whole tree | Not reached | Share | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `mxgvcgax-suzmu0` | `Changed` | `form-element-migration` | `23` | `5.7` | `1.6` | `0.3` | `0` | `0.1%` | `1 of 2` turbo runs found |
| `mxgvganp-shluah` | `Changed` | `form-element-migration` | `27` | `8.2` | `11.1` | `1.2` | `0` | `0%` | — |
| `mxgvogtg-fu7ljd` | `Changed` | `quickbooks-online-driver` | `50` | `7.7` | `7.6` | `0.6` | `1.7` | `22.5%` | `1 of 2` turbo runs found |
| `mxgw1eji-ux2xcg` | `Changed` | `form-element-migration` | `29` | `8.8` | `8.7` | `1.1` | `0` | `0%` | — |
| `mxgwxg89-3isbjr` | `Changed` | `quickbooks-online-driver` | `58` | `9.9` | `3.1` | `0.9` | `0` | `0%` | `1 of 2` turbo runs found |
| `mxgx2cv3-20gwpa` | `Changed` | `quickbooks-online-driver` | `58` | `6.1` | `8.8` | `0.8` | `1.1` | `12.9%` | `1 of 2` turbo runs found |
| `mxgx37uz-qt0s53` | `Tier` | `quickbooks-online-driver` | `58` | `7` | `11.3` | `1.1` | `0.9` | `7.6%` | — |
| `mxgxhdri-74r3n` | `PushStep` | `quickbooks-online-driver` | `58` | `7.1` | `10.8` | `0.6` | `5.4` | `50.6%` | — |
| `mxo7es43-ncm0sn` | `Changed` | `inventory-import` | `7` | `8` | `7.5` | `0.9` | `0.3` | `3.8%` | `1 of 2` turbo runs found |
| `mxoboqnv-qzh06p` | `Root` | `inventory-import` | `1` | `2.2` | `2.1` | `0` | `2` | `94.4%` | — |
