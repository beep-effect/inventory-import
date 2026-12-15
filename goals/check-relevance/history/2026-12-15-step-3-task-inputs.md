---
type: History
title: "check-relevance step 3: declared task inputs and merge_group/queue-push selection"
description: "TaskSpec evaluates declared turbo.json inputs and dependsOn closures, apps/taxonomy and apps/docs exclude unit tests from build, merge_group and queue pushes select by plan, dry-run checks match expectations, and check replay --last 200 reports 0 unresolved skipped reds."
---

# Step 3 verification: declared task inputs and merge_group/queue-push selection

Built on 2026-12-15 on `check-relevance/step-3-task-inputs` to close [step 3](../PLAN.md):

## Decisions settled and recorded

1. [`2026-12-15-merge-group-and-queue-pushes-select-by-plan.md`](../../../explorations/check-selection/decisions/2026-12-15-merge-group-and-queue-pushes-select-by-plan.md): `merge_group` (against `GROUP_BASE` / `origin/main`) and merge-queue landing pushes onto `main` (`QUEUE_PUSH == 'true'`, against `PUSH_BASE` / `HEAD^1`) select partitions and tasks using the same profile and declared task-input rules as `pull_request` (with `merge_group` keeping `laws-root` in `laws` under `--force` and `turbo-cache-write`, and non-queue pushes plus `03:17 UTC` nights remaining full).
2. [`2026-12-15-weekly-relevance-warms-cache-nightly.md`](../../../explorations/check-selection/decisions/2026-12-15-weekly-relevance-warms-cache-nightly.md): Plan for Step 5 nightly incremental warming (`--budget 800`) of `~/.cache/beep/ci-census` and `~/.cache/beep/ci-relevance` ahead of Monday's 7-day report.
3. [`2026-12-15-spec-box-7-counts-one-work-runner.md`](../../../explorations/check-selection/decisions/2026-12-15-spec-box-7-counts-one-work-runner.md): Ruleset `28105025` unchanged; [SPEC Box 7](../SPEC.md) clarified and checked from `#1671`, `#1786`, and `#1821`.

## Declared task inputs (`TaskSpec`) and build narrowing

- `apps/taxonomy/turbo.json`: Added `"inputs": ["$TURBO_DEFAULT$", "!test/**"]` to `build`.
- `apps/docs/turbo.json`: Separated `build` (`!test/**` plus `$TURBO_ROOT$/{apps,packages}/**/src/**`, `package.json`, and `tsconfig.json`) from `test:reference` (`dependsOn: ["build"]`, `inputs: ["test/Reference.hosted.test.ts", "vitest.reference.config.ts", "$TURBO_ROOT$/vitest.shared.ts"]`).
  - Live `bunx turbo run build --filter=@inventory/docs --dry=json`: `3762` inputs, `0` `apps/docs/test/*` paths.
  - Live `bunx turbo run test:reference --filter=@inventory/docs --dry=json`: `dependencies: ["@inventory/docs#build"]`, includes `test/Reference.hosted.test.ts`, `vitest.reference.config.ts`, `../../vitest.shared.ts`.
- `packages/tooling/tool/cli/src/commands/Check/TaskInputs.schema.ts`: Added `TaskSpec`, `TaskInputRule`, `TaskDep`, `resolveTaskSpecs`, `matchesInputRules` (matching Turborepo v2 exclusion-over-inclusion semantics), and transitive `workspaceTaskReached` closure walker.
- `packages/tooling/tool/cli/src/commands/Check/CiPlan.rules.ts`: Narrowed code partitions by declared task inputs/dependencies while preserving root-setting monotonicity (`changedSettingReach`), `rest-docs` `test:reference -> StaticReference`, `slow-grid` `@inventory/app#transit -> DataGrid`, and `NotReached` leaving out unreached partitions.
- `.github/workflows/ci.yml` & `CiPlan.task.ts`: Added `QUEUE_PUSH` and `PUSH_BASE` env propagation (keeping `runsLawsInPlan` `pull_request`-only so queue pushes retain `LEDGER_BASE` ledger verification in `laws`), and updated `PrePushWorkflows.data.ts` sha256 (`a514c8d0938a5ef2a724c82d84d4f54e7b3d57fc0a71abadc1c2b3e47241d94a`).

## Dry-run verification over live `profileFacts()` (`84` packages, `253` `taskReads`, `53` `taskSpecs`)

- `packages/kernel/test/Kernel.test.ts` (`pull_request`): `rest-others[check,lint,test]`, `laws-*`, `fallow-audit`, `similar-code-review` (`8` allocated; `rest-others` skips `build`; downstream packages and proofs left out).
- `packages/catalog/domain/test/Catalog.smoke.test.ts` (`pull_request`): `rest-longest[check,lint,test]`, `laws-*`, `fallow-audit`, `similar-code-review` (`8` allocated; `prove`, `verify`, `fold`, `mutants`, `web`, `two-reviewers`, `preview`, `rest-app`, `rest-docs`, `rest-others` left out).
- `apps/docs/test/Reference.test.ts` (`pull_request`): `rest-docs[check,lint,test]` with `extras: []` (`StaticReference` skipped).
- `apps/docs/test/Reference.hosted.test.ts` (`pull_request`): `rest-docs[all]{StaticReference}` (`build` and `StaticReference` retained).
- `packages/tooling/tool/cli/src/commands/Laws/Tags.check.ts` (`pull_request`): `rest-longest[check,lint,test]`, `cli-tests-second{Ripgrep}`, `rest-others[check]`, `rest-docs[build]{StaticReference}`, `rest-app[check]`, `laws-*`, `slow-grid[test:slow]{DataGrid}`, `mutants`, `fallow-audit`, `similar-code-review` (`14` allocated; `fold`, `prove`, `verify`, `web`, `two-reviewers`, `preview`, `slow-others`, `slow-app-first` left out).
- `docs/ci.md`:
  - `pull_request`: `laws-root` alone, `runsLawsInPlan=true`.
  - `merge_group`: `laws-root` alone, `runsLawsInPlan=false`.
  - `push` (`selectPush: true`): `laws-root` alone, `runsLawsInPlan=false` (runs `laws-root` in `laws` so `LEDGER_BASE` comparisons against the last passing push remain active).
  - `push` (`selectPush: false`) & `schedule`: all `21` non-PR partitions, `runsLawsInPlan=false`.
- `.oxlintrc.json` + `packages/kernel/test/Kernel.test.ts`: `rest-longest[lint]`, `rest-others[check,lint,test]`, `rest-docs[lint]`, `rest-app[lint]`, `web[lint]`, `laws-*`, `fallow-audit`, `similar-code-review` (`lint` kept monotonically alongside `check` and `test` on `@inventory/kernel`).
- `packages/tooling/tool/cli/src/commands/Check/TaskInputs.schema.ts`: Always-run rule file allocates all `23` partitions without task narrowing.

## Mandatory historical replay before enforcement (`bun run beep check replay --last 200`)

`check:replay` classifies skips at the job/partition level (`jobPartition`, e.g., `rest-others` for `rest`), so the zero unresolved skipped reds below cover job-level skips across 200 merged pull requests. Task-level skips inside retained partitions (such as omitting `build` inside an allocated `rest-others` run) are not individually replayed by `check:replay` and rely on declared `turbo.json` inputs plus the nightly forced run on `main`.

```text
check:replay: 200 merged pull requests (#1654 to #1854), 998 commits, 723 with checks; classified with the workspaces of each commit and its base as one graph, and today's turbo inputs.
  rest: 536 runs, 90 red; 44 would be skipped, 0 of them red
  web: 445 runs, 16 red; 45 would be skipped, 0 of them red
  slow: 508 runs, 15 red; 20 would be skipped, 0 of them red
  prove: 437 runs, 8 red; 70 would be skipped, 0 of them red
  verify: 414 runs, 4 red; 67 would be skipped, 0 of them red
  fold: 446 runs, 0 red; 65 would be skipped, 0 of them red
  reason: 426 runs, 0 red; 71 would be skipped, 0 of them red
  two-reviewers: 434 runs, 7 red; 51 would be skipped, 0 of them red
  preview: 499 runs, 2 red; 60 would be skipped, 0 of them red; 1 flake cleared by a later pass (#1661@bb0621c0)
  fallow: 557 runs, 80 red; 0 would be skipped, 0 of them red
check:replay: no job the profile would skip was red.
```
