---
type: History
title: "check-selection step 4: live hosted CI observations and closeout"
description: "Code audit (121/121 unit tests passing) and live hosted CI runs after #1798 confirming single-workspace package.json and workspace-scoped bun.lock skipping (#1974, #1901, #1881, #2112), rule-file run-everything (#1798), and root decisions/ and .agents/ markdown documents-only runs (#1782, #1940, #1785)."
---

# Step 4: live hosted CI verification and closeout

Step 4 builds on [the 100-PR replay for rule files, documents, and `bun.lock`](2026-12-09-step-4-run-everything.md)
(PR `#1466`) and [the 200-PR replay with the mechanical flake rule for workspace manifests](2026-12-15-step-4-manifests.md)
(PR `#1798`, merged `2026-12-15T07:46:33Z`). This note records the implementation audit and live hosted CI
observations verifying all four narrowings from
[the Step 4 decision](../../../explorations/check-selection/decisions/2026-12-05-the-run-everything-list-narrows-on-all-four-paths.md).

## Implementation audit

Inspected the selection and planning modules on `origin/main` (`75c66a4af5`):

- **Workspace manifests ([CheckProfile.schema.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts), [CheckChange.task.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckChange.task.ts), [CheckProfile.command.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckProfile.command.ts)):** `AlwaysRunPath.cases.Named` for `package.json` is absent from `alwaysRun`. Root `package.json` stays `Install`, workspace manifests classify as changes to their own workspace on `unionPackages` (base ∪ head dependency and script graphs), and non-workspace manifests remain `Unknown`.
- **`bun.lock` by workspace ([LockReach.rules.ts](../../../packages/tooling/tool/cli/src/commands/Check/LockReach.rules.ts)):** `lockReach` narrows lockfile diffs to affected workspaces and falls back to `Everything` when a side is missing/unreadable, a root-written section changed, the root workspace is reached, or a reached folder names no package.
- **Plan rule files only ([CheckProfile.schema.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts), [RuleFiles.test.ts](../../../packages/tooling/tool/cli/test/RuleFiles.test.ts)):** `ruleFiles` lists the 22 CLI modules that decide skips and is enforced against actual CLI imports.
- **Root `decisions/` and `.agents/` markdown ([CheckProfile.schema.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts)):** `documents.folders` holds `["docs/", "goals/", "explorations/", "decisions/", ".agents/"]` with `extensions: [".md"]`, while task inputs (such as `.agents/` module/schema indexes) are matched as code before `isDocument`.

Unit verification ran locally on `2026-12-17` across 5 files (`121/121` tests passed, zero rule files modified):
[RuleFiles.test.ts](../../../packages/tooling/tool/cli/test/RuleFiles.test.ts) (6),
[CheckProfile.test.ts](../../../packages/tooling/tool/cli/test/CheckProfile.test.ts) (54),
[CheckReplay.test.ts](../../../packages/tooling/tool/cli/test/CheckReplay.test.ts) (9),
[CiPlan.test.ts](../../../packages/tooling/tool/cli/test/CiPlan.test.ts) (40), and
[LockReach.test.ts](../../../packages/tooling/tool/cli/test/LockReach.test.ts) (12).

## Live hosted CI observations

### 1. Single-workspace `package.json` and workspace-scoped `bun.lock`

- **PR `#1974`** (`feat(knowledge): bind claim evidence and signed rulings to digests`, merged `2026-12-16T06:17:26Z`, merge `53219666ca`, head `5aa027a6b16620e234486953b6dbcb95819a1109`, Actions run `49729469909`, plan job `153191871272`):
  - Changed 10 files against `66e96577`: `packages/knowledge/domain/package.json` (adding `./*.rules` export plus `@beep/jsonc` and `@noble/hashes` dependencies), `bun.lock` (only `packages/knowledge/domain`'s entry changed), 3 files in `packages/knowledge/domain/`, 3 files in `packages/knowledge/contract/`, and 2 files under `goals/knowledge-domain/`. At `66e96577`, `@inventory/knowledge-domain` had no workspace dependents, and only `@inventory/knowledge-domain` depended on `@inventory/knowledge-contract`.
  - Hosted plan: `ci plan (pull_request): 11 of 26 partitions allocated`. Ran `rest-others` (`[tasks: check, lint, test]`), `rest-longest` (`[tasks: test]`, reached via `@beep/repo-cli#test`'s declared `$TURBO_ROOT$/bun.lock` input), `rest-docs` (`[tasks: build]`), `cli-tests-second`, the 5 law partitions, `fallow-audit`, and `similar-code-review`.
  - **Left out 15 of 26 partitions:** `rest-drivers`, `rest-modeling-heavy`, `rest-modeling`, `rest-app`, `web`, `slow-grid`, `slow-others`, `slow-app-first`, `two-reviewers`, `prove`, `verify`, `fold`, `mutants`, `reason`, and `preview`. Required gates (`Fleet / Check, test and build`, `Fleet / Proofs and search of the model`, `Fleet / Fallow similar code review`, `Fleet / Not held`) all passed.
- **PR `#1901`** (`feat(ui): draw status pills from the shared description and theme`, merged `2026-12-15T17:25:09Z`, merge `e72628ddc5`, head `64ed72df64f22ed9d7a57cf62d2dc15ec7dcd3c5`, Actions run `49598448334`, plan job `152734786299`):
  - Changed 7 files against `8b70fdad`: `packages/foundation/ui-system/ui/package.json` (adding `@beep/kit-description`), `bun.lock` (only `packages/foundation/ui-system/ui`'s entry changed), 4 sibling files inside `packages/foundation/ui-system/ui/`, and `goals/kit-description/PLAN.md`. At `8b70fdad`, `@inventory/ui` was imported by `@inventory/catalog-web`, `@inventory/review`, `@inventory/app`, `@inventory/docs`, `@inventory/access-web`, `@inventory/data-table`, `@inventory/form`, and `@inventory/taxonomy`.
  - Hosted plan: `ci plan (pull_request): 20 of 23 partitions allocated` — ran `@inventory/ui` and its dependents (`rest-longest`, `cli-tests-second`, `rest-others`, `rest-docs`, `rest-app`, `web`, `slow-grid`, `slow-others`, `slow-app-first`, `two-reviewers`, `fold`, `mutants`, `preview`, laws, `fallow-audit`, `similar-code-review`), and **left out 3 unrelated partitions:** `prove`, `verify`, and `reason`. Required gates passed.
- **Additional post-`#1798` single-workspace `package.json` PRs (without `bun.lock`):**
  - **PR `#1881`** (`705310b8f190d997d5a350d3ec7d2c934179b807`, merged `2026-12-15T16:01:53Z`, run `49576773164`, plan job `152659335176`) edited `packages/foundation/modeling/kit-description/package.json` plus 5 files (`@inventory/catalog-web`, `@inventory/review`, `@beep/kit-description`, `goals/kit-description/PLAN.md`); allocated `20 of 23` partitions and left out `prove`, `verify`, and `reason`.
  - **PR `#2112`** (`433964e75e89ddcfd4d592e65650e229addbab68`, merged `2026-12-17T08:07:10Z`, run `50002182679`, plan job `154147717442`) edited `packages/knowledge/host/package.json` plus 22 files (`apps/model` depends on `@inventory/knowledge-host`); allocated `20 of 26` partitions and left out `rest-drivers`, `rest-modeling-heavy`, `rest-modeling`, `web`, `fold`, and `reason`.

### 2. Rule files run everything

- **PR `#1798`** (`feat(check-selection): narrow workspace manifests off alwaysRun with replay flake rule`, merged `2026-12-15T07:46:33Z`, merge `5e6c6c850b`, head `bbfbb9c41116ad69816a52f8e807db54a3ca9c75`, Actions run `49489119090`, plan job `152351104407`):
  - Changed `Check.command.ts` and `CheckProfile.schema.ts` (both in `ruleFiles`).
  - Hosted plan: `ci plan (pull_request): 23 of 23 partitions allocated`, citing `packages/tooling/tool/cli/src/commands/Check/Check.command.ts changed since 3b092667, and a skip is decided by packages/tooling/tool/cli/src/commands/Check/Check.command.ts.` All 23 partitions ran and passed.

### 3. Root `decisions/` and `.agents/` markdown as documents

- **Root `decisions/`:**
  - **PR `#1782`** (`0f24f9b90ddee90697d6f8e1d53c399788844f1f`, merged `2026-12-15T04:51:22Z`, run `49465991237`, plan job `152274445197`) added 3 files under root `decisions/` alone; `The plan of this run` ran inline laws, required gates `Check, test and build` and `Proofs and search of the model` passed, and `matrix.name`, `Preview`, `Fallow audit`, and `Fallow similar code review` were all `skipped`.
  - **PR `#1940`** (`b43bf51e43cc82120376643b79ca12bbd92efe04`, merged `2026-12-15T20:30:06Z`, run `49637435831`, plan job `152874835766`) added 3 root `decisions/` files and 1 under `explorations/agent-autonomy/decisions/`; `Fleet / The plan of this run` ran inline laws, both required gates passed, and `Fleet / matrix.name`, `Fleet / Preview`, `Fleet / Fallow audit`, and `Fleet / Fallow similar code review` were `skipped`.
- **`.agents/` markdown:**
  - **PR `#1785`** (`4f1ba88ce971dea4fd6d8abb71b7c59a4d60ba01`, merged `2026-12-15T05:09:15Z`, run `49468390229`, plan job `152282355421`) modified `.agents/skills/orchestrate/SKILL.md` and `goals/orchestrate/` markdown; `The plan of this run` ran inline laws, both required gates passed, and `matrix.name`, `Preview`, `Fallow audit`, and `Fallow similar code review` were `skipped`.

## What was not observed

No organic merged PR after `#1798` touched *strictly* a single workspace `package.json` with zero sibling workspace files. Because `runsEverything` in [CheckProfile.schema.ts](../../../packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts) inspects `alwaysRun` and `bun.lock` before placing any other changed path — and sibling workspace edits can only widen allocated partitions, never narrow them — leaving out 15 of 26 partitions on `#1974` and 3 of 23 on `#1901` establishes on live hosted CI that neither a workspace `package.json` nor a workspace-scoped `bun.lock` triggers run-everything and that dependent reach follows the workspace graph. Isolated single-file manifest diffs are covered by [CheckProfile.test.ts](../../../packages/tooling/tool/cli/test/CheckProfile.test.ts) and [CiPlan.test.ts](../../../packages/tooling/tool/cli/test/CiPlan.test.ts).
