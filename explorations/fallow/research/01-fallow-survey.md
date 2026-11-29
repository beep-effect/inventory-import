---
type: Research
title: "fallow for inventory-import: research and a read-only trial run"
description: "What each of fallow 3.51.0's sixteen areas does, how it maps onto this repository's existing gates, a read-only run of its analyses against main at e3ab24c9 with 21 findings checked by hand, and drafts of a config and a workflow."
from: explorations/fallow
---

> **Note added by the orchestrator (2026-11-29).** A first reading of the per-package counts suggested the draft
> config's `packages/foundation` and `packages/tooling` ignores hid real code. Re-measured without them (goal
> `fallow`, step 2): the result is the same 61 issues, and `packages/tooling/tool` still reports 4. The drop from 593
> comes from the config's rules (`ignoreExportsUsedInFile`, `effect.schemaExportsAsTypes`, the entries), not from
> the ignores. The two ignores are left out of the committed config; the workspace warning they silenced stays.


Date 2026-11-29. fallow **3.51.0** (npm `latest`, published 2026-11-29; local clone `~/YeeBois/references/fallow` HEAD
`ffdec1888`; Action tag `v3.51.0` = `v3` = commit `5b990f232d59e88033221c8e50e077970d9f03fd`). License MIT (CLI,
LSP, MCP, Action, skills). Target: `~/YeeBois/opportunities/inventory-import` on `main` at `e3ab24c9`.

Legend: **[ran]** = I ran it against the repo; **[src]** = read in fallow's source or in-repo docs; **[web]** = read only
on fallow.tools.

---

## 0. How the run was done (read-only proof)

- Installed into the scratchpad: `bun add fallow@3.51.0` (then `fallow-type-aware@3.51.0`). Binary verification
  printed `verified: yes ... fallow 3.51.0 signed`.
- Every run used `FALLOW_CACHE_DIR=<scratch>/fallow-run/cache`, `TMPDIR=<scratch>/fallow-run/tmp` (audit's base
  worktree goes to `$TMPDIR/fallow-audit-base-*`), `FALLOW_TELEMETRY_DISABLED=1`, `FALLOW_UPDATE_CHECK=off`,
  `FALLOW_CLAUDE_CODE_HINT=off`. Draft config passed with `--config <scratch>/fallow-run/draft.fallowrc.jsonc`.
- `git status --porcelain` before: empty. After: one line, ` M goals/defaults-at-boundaries/PLAN.md`. **fallow did
  not write it**: its mtime is 07:06:47, before the audit started (07:09:56), and the diff is a prose edit about
  Codex model routing ("lanes launched from 2026-11-29 use `gpt-6.2-sol`") — another session edited the primary
  clone while I worked. I left it alone. No fallow dir appeared in the repo; `git worktree list` count was 74 before
  and after the audit (its temporary base worktree was created and removed under my `$TMPDIR`).
- Outside the repo fallow touched only `~/.config/fallow/impact/5b36555fc6a713ce.json.lock` (an empty lock file;
  Impact stays disabled; `~/.config/fallow/telemetry.json` says `enabled: false`, from an earlier use on 2026-08-17).
- Raw outputs: `<scratch>/fallow-run/*.json` (`dead-code`, `dead-code-typeaware`, `dc-cfg`, `dupes`, `dupes-cfg`,
  `health`, `health-cfg`, `architecture`, `audit`, `security`, `mutation-plan`, `recommend`, `flags`,
  `workspaces`, `doctor`, `agent-install-dryrun.txt`, `mcp-tools.jsonl`).

## 1. Headline numbers [ran]

| Run | Wall time | Result |
|---|---|---|
| `fallow doctor` | 0.6 s | pass, with a `workspaces` warn: `packages/*` matches `packages/foundation` and `packages/tooling` (no package.json); `scratchpad/` has a package.json but is no workspace. 31 workspaces found |
| `fallow dead-code` (zero config) | 0.61 s, 630 MB | **593 issues**: 106 unused files, 301 unused exports, 135 unused types, 6 unused deps, 3 unused class members, 1 unresolved import, 5 unlisted deps, 2 unlisted binaries, 3 duplicate exports, 30 circular deps, 1 unused component prop. 1,051 entry points (661 from package.json, 390 from plugins) |
| `fallow dupes` | 0.33 s | 309 clone groups, 12,997 duplicated lines, **6.95 %** of 186,911 lines in 934 files |
| `fallow health` | 2.1 s | **score 63.6, grade C**; 312 functions over thresholds (73 critical, 81 high, 158 moderate); biggest penalties circular deps 10.2, unit size 10.0, maintainability 5.4 |
| `fallow architecture` | 0.42 s | 30 cycles; 0 boundary/policy (none configured, so not measured) |
| bare `fallow` (combined) | 0.73 s cold, 0.77 s warm | exit 0 (bare run does not gate in json without `--fail-on-issues`) |
| `fallow audit --base HEAD~10` | 11.4 s | verdict **fail**; 451 changed files; introduced: 44 dead-code (27 cycles, 9 exports, 8 types), 3 complexity, 5 clone groups, 8 diff-risk (`@ts-nocheck` added in `ScratchDirectives.rules.ts`) |
| `fallow security` | 2.0 s | 17 candidates, advisory gate pass (rules off by default, effective warn) |
| `dead-code --type-aware` (TS-Go 7.0.2 sidecar) | 9.7 s | 349 candidates: 195 confirmed no static refs, 9 confirmed used (the 3 class-member FPs gone; unused types 135 → 39), 92 abstained (13 blocking diagnostics), 53 unresolved; 8 of 26 tsconfigs complete. Adds 612 `private-type-leaks` (warn) |
| `mutation --plan packages/catalog/model/src` | 3.1 s | 9,413 mutants planned over 148 files, 114 test files, runner Vitest 5.1.2 (supported `>=4.1 <6`). Runs no code |
| **With the draft config** (§9) | ~0.6 s | dead-code **593 → 62**; dupes 309 → 129 groups, **6.95 % → 1.64 %**; health **63.6 C → 73.6 B**, 312 → 161 over threshold |

Detected plugins at the root [ran `fallow list --plugins`]: oxfmt, oxlint, typescript, turborepo, syncpack, vite,
vitest, tailwind, wrangler, alchemy. (React is detected as a framework by `recommend`.) There is also a built-in
Effect awareness: rules `unused-effect-layers`, `unused-tagged-errors`, `unproduced-catch-tags` and config
`effect.schemaExportsAsTypes` [src `schema.json`, issue-types.md]; all three Effect rules found 0 here.

## 2. Hand-checked findings (21) [ran + read the code]

| # | Finding | Verdict | Why |
|---|---|---|---|
| 1 | unused file `apps/inventory/src/web/lib/Browser.runtime.ts` | **TP** | `browserRuntime` is imported nowhere; `useSavedProgress` takes the runtime as a parameter |
| 2 | unused file `alchemy.run.ts` | **FP** | the alchemy plugin's `**/alchemy.run.*` entry pattern only activates in a workspace that depends on `alchemy`; the root does not (only `overrides`) |
| 3 | unused file `apps/inventory/public/theme-init.js` + unresolved import `/theme-init.js` in `index.html` | **FP** | Vite `public/` asset loaded by URL |
| 4 | unused file `packages/catalog/model/src/Catalog.handlers.ts` | graph-TP, intentional | a compile-time registry ("where a handler that reaches past the ports stops compiling"); not in `exports` |
| 5 | unused files `packages/kernel/test/*.types.ts` | **FP** | type tests the type-checker reads via `tsconfig.test.json` |
| 6 | unused class members `SheetReader.push/finish/warnings` | **FP** (syntactic) | used as `read.reader.push(...)` in `Xlsx.ts`; `--type-aware` confirmed all three used |
| 7 | unused devDep `@shadcn/lint` | **FP** | an oxlint `jsPlugins` entry in `.oxlintrc.shadcn.jsonc`, a filename fallow's oxlint plugin does not read |
| 8 | unused deps `@hookform/resolvers`, `date-fns` (apps/inventory) | **TP** | no import anywhere (only a string in a scratch test) |
| 9 | unused dep `@effect/atom-react` in `packages/client` | **TP** | not imported in client `src` or `test` |
| 10 | cycle `Draft.state.ts ↔ internal/draftConfirm.ts` (+ 16 more in catalog-web) | **TP** | value imports both ways (`DraftEffect`, `HeldBack`... and `reached`) |
| 11 | cycle `Otlp.layer.ts ↔ Telemetry.layer.ts` | graph-TP, benign | Telemetry lazy-loads Otlp with `import()` (its own chunk) and Otlp imports `plugIn` back |
| 12 | unused type `ImportKey` (`ImportKey.id.ts`) and ~90 more `export type X = typeof X.Type` | graph-TP, **conflicts with `laws schema-types`** | the law requires every exported schema to export its type under its own name |
| 13 | unused exports `cases`, `isAnyOf` (`Allowance.state.ts`) | graph-TP, intentional | `export const { guards, cases, isAnyOf } = State`; only `guards` is used, by namespace import |
| 14 | unused exports `FieldStart`... (`csv/internal/machine.ts`), 25 `*Command` in `Laws.command.ts`, patch-proof aggregates | graph-TP, noise | used in the same file; `ignoreExportsUsedInFile: true` removes them |
| 15 | unused re-export `apiPrefix` from `Api.contract.ts` | **TP** | consumers import `Version.data.ts` directly |
| 16 | unlisted dep `@alchemy.run/domain` (`ScratchTemplates.slow.test.ts`) | **FP** | an `import.meta.resolve(...)` probe, not an import |
| 17 | unlisted dep `effect` from root `vitest.retries.ts`/`vitest.shared.ts` | **TP** (minor) | the root package.json does not declare `effect`; bun hoisting hides it. `laws boundaries` reads workspaces, not these root files |
| 18 | clone `ItemReplaced.event.ts` ≈ `ItemRestored.event.ts` (24 lines) | **TP** | identical apply bodies, only the description differs |
| 19 | clone inside `utils/src/Predicate.ts` (91–114 vs 315–338) | FP-ish | a type-parameter overload ladder |
| 20 | security `prototype-pollution` on `Layer.merge(...)` (`App.layer.ts:122,229`) | **FP** | an Effect Layer combinator matched as a recursive object merge |
| 21 | security `ssrf` `Upload.atoms.ts:431`; `client-server-leak` on `import.meta.env.DEV` | **FP** | same-origin relative API path; `DEV` is a public Vite flag |

Tally over 21: **7 actionable TP** (1, 8, 9, 10, 15, 17, 18), **5 graph-correct but intentional under the repo's own
doctrine** (4, 11, 12, 13, 14), **9 FP** (2, 3, 5, 6, 7, 16, 19, 20, 21). Dead-code/architecture alone (16 checked):
6 FP (37 %), 5 doctrine noise, 5 actionable. Security: 3/3 checked FP. Every dead-code FP class except #6 is
config-fixable; #6 is fixed by `--type-aware`. After the draft config, the 62 remaining are mostly the
actionable kind (the 30 cycles, 5 unused deps, `Browser.runtime.ts`, `apiPrefix`, 2 unlisted).

## 3. Per area

### 3.1 Dead code — **adopt-advisory, then gate the deps part**
- Detects unused files, exports, types, enum/class/namespace members, component props, unused/unlisted/type-only/
  test-only deps, unlisted binaries, duplicate exports, stale suppressions, catalog entries, overrides, plus the
  three Effect rules [src]. `fallow dead-code`, `--trace <file>:<export>`, `--trace-dependency`, `fallow fix
  --dry-run` / `fix --yes`, `--save-baseline/--baseline`, `--production`, `--workspace`, `--changed-workspaces`.
  Config: `entry`, `supportEntry`, `dynamicallyLoaded`, `ignorePatterns`, `ignoreFindings`, `ignoreDependencies`,
  `ignoreExports`, `ignoreExportsUsedInFile`, `keepExportTags`, `publicPackages`, `effect`, `rules`, `overrides`.
  Stable, free, no sidecar.
- Value here: real unused deps and dead files the repo has no gate for (syncpack checks versions, not use).
  `laws boundaries` overlaps only on *undeclared* deps (and is stricter there for workspace packages); fallow adds
  unused deps, unused files/exports, and root-file deps that boundaries does not read.
- Traps for this stack [ran]: `laws schema-types` companion types (#12) → `effect.schemaExportsAsTypes` +
  `unused-types: warn`; namespace-read modules and one-block-per-file → `ignoreExportsUsedInFile`; package.json
  pattern `exports` (`./*.handler` etc.) are honoured as entry points (661 from package.json) but files outside the
  kind endings (`*.handlers.ts`) are not; root `alchemy.run.ts`; Vite `public/`; oxlint jsPlugins in non-standard
  config names; `scratchpad/`; type tests. Layer/Service exports caused no FP I saw.

### 3.2 Dependencies — **adopt (gate unused + unlisted deps)**
Part of dead-code (rules `unused-dependencies`, `unused-dev-dependencies`, `unlisted-dependencies`,
`type-only-dependencies`, `test-only-dependencies`, `dev-dependencies-in-production`, catalog rules). These are
project-level rules: `overrides` cannot change them [src schema]. 5 TP / 1 FP here. Overlap: `laws boundaries`
(undeclared imports, per-workspace) and syncpack (version consistency) — complementary, not duplicate.

### 3.3 Duplication — **adopt-advisory**
`fallow dupes` (token clones, families, mirrored directories), `--trace dup:<fingerprint>`, config
`duplicates.{mode,minTokens,minLines,threshold,ignore,skipLocal,crossLanguage}`. No existing gate. Excluding
`scratchpad/` and the shadcn registry components drops 6.95 % → 1.64 %. Remaining clones are mostly model command
pairs (DecideRow/UndoRowStep, ItemReplaced/ItemRestored) where the block-files doctrine may want the copy.

### 3.4 Similar code — **skip for now**
Opt-in `fallow similar-code`; needs the `fallow-similar-code@<same version>` companion and a one-time local model
download (`jinaai/jina-embeddings-v2-base-code`, pinned revision) that only a human may authorize
(`similar-code setup --local`) [src docs/similar-code-analysis.md]. Advisory only, never gates. Not run.

### 3.5 Health — **adopt-advisory (report, no gate)**
`fallow health` (`--score`, `--hotspots`, `--targets`, `--ownership`, `--coverage-gaps`, `--css`, `--group-by`,
`--save-baseline`, `--format badge`); config `health.{maxCyclomatic=20,maxCognitive=15,maxCrap=30,maxUnitSize=60,
maxFileLines,thresholdOverrides,ignore,...}`. No overlap: `quality ceilings` caps strict-mode exceptions in screen
packages, `laws/internal/budget.ts` bounds the laws' own parser — neither measures complexity. Top offenders are
real (`RegionBody` cyclomatic 111/784 lines, `layoutSheet` 62, `proposeByRule` 51). Hotspots were 0 (no churn
weighting emerged). Gating on 161 existing findings would need a baseline.

### 3.6 Architecture — **cycles: adopt-advisory; boundaries: skip (overlaps `laws boundaries`)**
`fallow architecture` (`--cycles`, `--boundaries`, `--policy`), `fallow guard <files>`; config `boundaries`
(presets layered/hexagonal/feature-sliced/bulletproof/deep-modules, `zones`, `rules` with `allowTypeOnly`,
`coverage`, `calls.forbidden`), `rulePacks`, `circularDependencies`. `laws boundaries` (686 lines) already enforces
per-workspace dependency direction from `beep.family/context/layer`, undeclared deps, no path into `apps/`, the
scratchpad ban, and kind-file loading through `exports` — fallow's path-glob zones cannot express the kind registry
or `exports` resolution, so a second copy would drift. Cycles are new value: no repo gate finds them, and 17+ are
real value cycles in catalog-web/review.

### 3.7 Changed code — **adopt (this is the CI surface)**
`fallow audit` (`--base`, `--gate new-only|all`, `--worsened`, `--staged`, per-analysis baselines,
`--walkthrough-guide/--walkthrough-file` for agent review), `fallow review --brief` (orientation, exit 0), global
`--changed-since`, `--changed-workspaces`. It builds the base snapshot in a temporary detached git worktree under
`$TMPDIR` [src `api/src/runtime/audit.rs`, ran]. `new-only` needs no baseline file. Distinct from `check:changed`
(the repo's turbo task scoper).

### 3.8 Type-aware analysis — **adopt as an opt-in refinement, not in CI yet**
`--type-aware` (config `typeAware`, Action input `type-aware`, `type-aware-require`) runs a TypeScript-Go 7.0.2
sidecar (`fallow-type-aware@<same version>`, ~30 MB); `FALLOW_TYPE_AWARE_BACKEND=tsrs` is experimental and the repo's
`tsrs 7.1.0-beta.tsrs5` is in its range [src]. Stable contract, fail-closed. Here it removed the class-member FPs
and 96 unused types, but only 8/26 projects were complete (13 blocking diagnostics, likely the effect-tsgo patched
setup), and it adds 612 `private-type-leaks` (warn) that I did not triage.

### 3.9 Runtime coverage — **skip**
Merges V8/Istanbul coverage into health/audit (`fallow health --runtime-coverage <dir>`, `fallow coverage
setup|analyze|upload-inventory|review-packet|deployment-changes`). Needs the `@fallow-cli/fallow-cov` sidecar
(npm license field "SEE LICENSE IN LICENSE", not MIT; not in the open repo). One local capture is free;
continuous/multi-capture needs a paid Fallow Cloud license (30-day trial via email) [src license.md, web]. A
Cloudflare Worker gives no `NODE_V8_COVERAGE`; the browser side would need a beacon. Not run.

### 3.10 Mutation testing — **skip (overlaps `beep-cli mutants`)**
`fallow mutation` (`--plan` runs no code; a run executes the project tests on generated mutants; `tasks`,
`inspect`, `--recheck`, `--compare`, `export`), config `mutation.{runner,operators,minScore,concurrency,
mutantsPerLine,functionScope,typecheck,runnerConfig,runnerProjects,...}`, Action inputs `mutation*` (off by
default). Refuses a dirty tree, writes instrumented files under `<cache>/mutation/runs/`, `--workspace` exits 2 in
v1. Supports Vitest 4.1–5, so it would run here. The repo's `beep-cli mutants` is the opposite design: a curated
`mutants.json` per model package (3 entries in catalog/model, usage/model) run in package copies against the
*proofs and stories*. fallow would plan 9,413 operator mutants for catalog/model alone. They answer different
questions; running both doubles a slow lane. If wanted later: advisory `mutation --plan --base` for agents only.

### 3.11 Security candidates — **skip**
`fallow security` (opt-in rules `security-sink`, `security-client-server-leak`; `--gate new|newly-reachable`,
exit 8). Candidates for an agent to verify, not SAST. 3/3 checked FP on this stack (`Layer.merge` as prototype
pollution, same-origin `request` as SSRF, `import.meta.env.DEV` as a secret).

### 3.12 GitHub Action — **adopt, advisory first** (§6)
### 3.13 Fallow for coding agents — **adopt selectively** (§5)
### 3.14 MCP server — **adopt (pinned bunx)** (§5)
### 3.15 Agent skills — **adopt `fallow` skill only, via `.agents/skills` + link** (§5)
### 3.16 Health badge — **skip** (§7)

## 4. Overlap with existing gates (summary)

| fallow | Existing gate | Relation |
|---|---|---|
| boundaries / `guard` | `laws boundaries` | duplicate and weaker → off |
| unlisted deps | `laws boundaries` (undeclared imports) | partial overlap; fallow also covers root config files |
| unused deps/files/exports | none (syncpack = versions only) | new |
| cycles | none | new |
| duplication | none | new |
| complexity/health | none (`quality ceilings` is about strict exceptions) | new |
| mutation | `beep-cli mutants` (curated) | different method, overlapping purpose → skip |
| `unused-types` | `laws schema-types` requires companion types | **conflict** → `schemaExportsAsTypes` + warn |
| `added-suppression` diff-risk | `laws diagnostics`/`assertions` ledgers | adjacent; fallow flags new `@ts-nocheck` |
| pre-commit hook / agent gate | `.claude/hooks/*`, `check:changed` before commit | parallel; see §5 |

## 5. Agent installation: what fallow recommends and how it lands here

`fallow agent install --dry-run` [ran] detected claude, codex, cursor and would write:

| Path | What |
|---|---|
| `AGENTS.md` | a marked "fallow task map" block (+ a Codex routing block) |
| `CLAUDE.md` | appended `@AGENTS.md` import block |
| `.agents/skills/fallow` (46 files), `.agents/skills/fallow-setup` (5) | embedded copies (pointer files to `node_modules/fallow/skills/*` when fallow is installed) |
| `.claude/skills/fallow`, `.claude/skills/fallow-setup` | separate embedded copies |
| `.mcp.json`, `.codex/config.toml`, `.cursor/mcp.json` | **skipped**: only a machine-local launcher existed; with fallow as a devDependency it writes `npx --no fallow-mcp` |
| `.claude/settings.json` + `.claude/hooks/fallow-gate.sh` | PreToolUse Bash gate: on `git commit`/`git push` runs `fallow audit` and blocks (exit 2) on verdict fail; needs bash + jq; fails open on runtime errors |
| `.codex/hooks.json` + `.codex/hooks/fallow-gate.sh` | the same for Codex (after `/hooks` trust) |

Other channels [web]: Claude Code plugin `/plugin marketplace add fallow-rs/fallow-skills` then `/plugin install
fallow@fallow-skills` (7 skills: fallow, fallow-setup, fallow-review, fallow-mutation, fallow-cloud-setup,
cargo-fallow, fallow-codex-onboarding); Codex plugin; `npx skills add fallow-rs/fallow-skills`. Git hook:
`fallow hooks install --target git` (pre-commit `fallow audit --staged`). Skill rules worth keeping: always
`--format json --quiet`, never `fallow watch`, `--dry-run` before `fix`, never enable telemetry, run `fallow doctor`
first, ask before a mutation run.

How it should land in this repo (my proposal, all hand-written rather than `agent install`):
- **Skill**: the repo keeps skills in `.agents/skills/` and *symlinks* them into `.claude/skills/` and
  `.codex/skills/` (docs/agents.md), and enables each by name in `.codex/config.toml` `[[skills.config]]`.
  `agent install` writes two real copies instead and does not touch the Codex enable list. Install with
  `fallow agent install --harness codex --without mcp --without hooks --without guide` (writes only
  `.agents/skills/fallow{,-setup}`), then add the two symlinks and two `[[skills.config]]` entries by hand. With
  fallow as a devDependency the skill is a pointer to `node_modules/fallow/skills/fallow`, so it never drifts.
  `fallow-setup` adds little once this config exists; keep only `fallow`.
- **MCP** (`.mcp.json`, repo convention of exact pins through bunx; verified: starts, 45 tools):
  ```json
  "fallow": { "command": "bunx", "args": ["--package", "fallow@3.51.0", "fallow-mcp"],
              "env": { "FALLOW_TELEMETRY_DISABLED": "1", "FALLOW_UPDATE_CHECK": "off" } }
  ```
  plus `"fallow"` in `.claude/settings.json` `enabledMcpjsonServers` and a matching `[mcp_servers.fallow]` in
  `.codex/config.toml`. stdio transport. 45 tools [ran `tools/list`]; 41 annotated read-only; `fix_apply` edits
  source, `submit_feedback` files a public GitHub issue (on submit), `analyze`/`check_changed`/`find_dupes`/
  `check_health` are not marked read-only (they write cache/baselines). Cloud tools (`get_cloud_*`) need
  `FALLOW_API_KEY`. Env knobs: `FALLOW_BIN`, `FALLOW_TIMEOUT_SECS` (120), `FALLOW_MCP_MAX_OUTPUT_BYTES`,
  `FALLOW_MCP_SKILLS`. Consider `fix_apply` and `submit_feedback` in the deny list.
- **Hooks**: the repo already has `.claude/hooks/gh-pr.sh` (PreToolUse Bash) and runs `bun run check:changed` before
  every commit. The fallow gate would add an 11 s audit (on this repo, vs HEAD~10) to every agent commit and push,
  and today fails on 44 inherited-looking cycles (the file-kind renames re-introduce them). Skip until the cycles
  are settled.
- **AGENTS.md / CLAUDE.md**: CLAUDE.md is hand-curated ("moved out word for word", docs/ map). Rather than fallow's
  marked block, add one line to `docs/commands.md`/`docs/agents.md`: "before deleting an unused export or
  dependency run `bunx fallow dead-code --trace <file>:<export>` / `--trace-dependency <name>`; never `fallow
  watch`."
- **Package**: add `fallow` to the root `catalog` at `3.51.0` and `"fallow": "catalog:"` in root devDependencies
  (the Action resolves a Bun `catalog:` spec to the version [src action.yml `version`]); `fallow-type-aware` at the
  same version only if type-aware is wanted. syncpack/`version-sync` must accept it.

## 6. GitHub Action

[src action.yml, action/README.md] `fallow-rs/fallow@<ref>`, composite. It `npm install -g --ignore-scripts
fallow@<version>` (version from the input, else root package.json's fallow spec incl. `catalog:`, else latest) and
verifies the binary (Ed25519 + SHA-256) with code from the checked-out Action. Needs Node on the runner.

- Main inputs: `command` (empty = all; `audit`, `dead-code`, `architecture`, `dupes`, `health`, `security`, `fix`),
  `root`, `config`, `format` (default sarif), `fail-on-issues` (default true; for audit it gates the verdict),
  `changed-since`, `auto-changed-since`, `gate`, `worsened`, `baseline`/`save-baseline`/`fail-on-stale-baseline`,
  `dead-code-baseline`/`health-baseline`/`dupes-baseline`, `comment`, `review-comments`, `annotations`,
  `comment-layout: gate-only`, `sarif`, `github-token`, `branded-token`, `type-aware`, `workspace`,
  `changed-workspaces`, thresholds (`max-cyclomatic`...), `min-score`, `threshold`, `mutation*`, `version`, `args`.
- Permissions: `contents: read`; `pull-requests: write` (sticky comment, review comments); `checks: write`
  (native "Fallow" Check Run); `security-events: write` only with `sarif: true`; `id-token: write` optional — lets
  it post as the Fallow app through a Fallow Cloud token broker, else as `github-actions[bot]`.
- Outputs: `results`, `sarif`, `issues`, `verdict`, `gate`, `gates-failed/warned/skipped/passed`,
  `analysis-degraded`, `changed-files-unavailable`, `baseline-*`, `requests-unapplied`, `post-skipped-reason`.
  Also job summary and a `fallow-pr-details.json` artifact.
- Modes: `command: audit` = new-only gate vs the PR base (no baseline file; shallow checkout works, `fetch-depth: 0`
  recommended); full runs with `baseline` files; `fail-on-issues: false` = report-only.
- Caching: built in (`actions/cache` keyed by root digest + package.json hashes; mutation cache separate).
- Pinning: by SHA `fallow-rs/fallow@5b990f232d59e88033221c8e50e077970d9f03fd # v3.51.0` (the Action pins its own
  inner actions by SHA). CLI version is independent of the Action ref.
- Free vs account: everything except the branded-token broker (optional, Fallow Cloud, no account needed) and
  runtime-coverage cloud inputs is free. SARIF upload to Code Scanning is free on public repos only; a private repo
  needs GitHub Advanced Security (the Action warns and skips). Telemetry is off in CI unless `FALLOW_TELEMETRY` is
  set.

Draft job (new file `.github/workflows/fallow.yml`, so it never touches the required "Check, test and build"
job in `ci.yml`; not run):

```yaml
name: Fallow

on:
  pull_request:

permissions:
  contents: read

concurrency:
  group: fallow-${{ github.ref }}
  cancel-in-progress: true

jobs:
  audit:
    name: Fallow audit (advisory)
    runs-on: ubuntu-latest
    timeout-minutes: 10
    permissions:
      contents: read
      pull-requests: write
      checks: write
    env:
      FALLOW_TELEMETRY_DISABLED: "1"
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version-file: .tool-versions
      # The syntactic analysis reads package.json files, not node_modules (doctor: "runs without a node_modules
      # directory"); add bun + `bun install --frozen-lockfile` only if type-aware is turned on. Not verified on CI.
      - uses: fallow-rs/fallow@5b990f232d59e88033221c8e50e077970d9f03fd # v3.51.0
        with:
          command: audit
          config: .fallowrc.jsonc
          version: 3.51.0
          fail-on-issues: false   # advisory until Benjamin makes it a gate
          comment: true
          comment-layout: gate-only
          annotations: true
          branded-token: false
```

## 7. Health badge

`fallow health --format badge > .github/badges/health.svg` writes a self-contained SVG (no external host; works for
private repos); the docs' workflow regenerates it on each push to `main` and commits it with `contents: write`
[web]. Optional shields.io JSON endpoint only for public repos. Here it would show 63.6 C (73.6 B with the
config) and needs a bot that pushes to `main`, which the repo's rules forbid for agents. Skip.

## 8. Paid parts, telemetry, license

- MIT. Paid: Fallow Cloud — continuous runtime coverage, cloud MCP (`api.fallow.cloud/mcp`), license JWT
  (`FALLOW_LICENSE`), 30-day trial. Nothing in the static analyses, audit, Action, MCP or skills needs it.
- Telemetry [src docs/telemetry.md]: **opt-in, off by default**, off in CI unless `FALLOW_TELEMETRY` is set;
  kill switches `FALLOW_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1`; `fallow telemetry status|enable|disable|inspect`.
  Coarse workflow events only (no paths, names, code). Separate network: the human-TTY update check
  (`FALLOW_UPDATE_CHECK=off`), the Claude Code plugin hint on stderr (`FALLOW_CLAUDE_CODE_HINT=off`), and local
  Impact value tracking (opt-in, `fallow impact enable|disable`).

## 9. Draft config (`.fallowrc.jsonc` at the root) [ran]

The tested file is `<scratch>/fallow-run/draft.fallowrc.jsonc`. Two corrections after the run: the root
`workspaces` globs still produce the `packages/foundation`/`packages/tooling` warnings (they come from the root
package.json, so narrow those globs or add both to `ignorePatterns`), and `theme-init.js` needs
`"apps/inventory/public/**"` in `ignorePatterns` (only the unresolved import was silenced). `**/dist/**` and
`vendor/**` matched nothing (kept only if build output can appear).

```jsonc
{
  "$schema": "./node_modules/fallow/schema.json",
  "ignorePatterns": ["scratchpad/**", ".scratch/**", "apps/inventory/public/**", "packages/foundation", "packages/tooling"],
  "supportEntry": ["alchemy.run.ts", "apps/inventory/scripts/*.mjs"],
  "dynamicallyLoaded": ["packages/*/test/**/*.types.ts", "packages/catalog/model/src/Catalog.handlers.ts"],
  "ignoreUnresolvedImports": ["/theme-init.js"],
  "ignoreDependencies": ["@shadcn/lint"],
  "ignoreExportsUsedInFile": true,
  "effect": { "schemaExportsAsTypes": true },
  "rules": {
    "unused-types": "warn",
    "boundary-violation": "off",
    "policy-violation": "off"
  },
  "duplicates": { "ignore": ["packages/ui/src/components/**"] },
  "health": { "ignore": ["packages/ui/src/components/**"] }
}
```
Verified [ran, `fallow-run/final.fallowrc.jsonc`]: 61 issues, no workspace diagnostics, all 31 workspaces kept, the
only unused file left is `Browser.runtime.ts` (TP). The 3 `SheetReader` class-member FPs remain without `--type-aware`.

## 10. Open decisions (Benjamin's)

1. **Adopt at all, and which areas.** Recommend: dead code + dependencies, cycles, duplication, health as
   reports; skip boundaries, mutation, security, similar-code, runtime coverage, badge.
2. **Blocking vs advisory in CI.** Recommend advisory (`fail-on-issues: false`) for two weeks of PRs, then gate
   `audit` new-only on dead code + deps only.
3. **Baseline vs fix-first.** Recommend fix-first for the small set (5 unused deps, `Browser.runtime.ts`,
   `apiPrefix`, root `effect` dep) and rely on audit `new-only` for the rest; no committed baseline files.
4. **The 30 cycles** (catalog-web Draft.state ↔ internal/draft*, review ReviewDraft ↔ ReviewRegion.schema). A
   real design question: break them, or allow them (`circularDependencies` config / suppression with reason).
   They are the main reason the audit and health score fail. Recommend: decide per package before any gate.
5. **`unused-types` vs `laws schema-types`.** Recommend `schemaExportsAsTypes: true` + `unused-types: warn`
   (the law wins).
6. **Same-file exports** (`ignoreExportsUsedInFile`). Recommend `true`: the one-block-per-file and namespace-read
   habits are deliberate.
7. **Boundaries.** Recommend off; `laws boundaries` stays the one owner.
8. **Mutation.** Recommend no; `beep-cli mutants` stays the owner. Revisit only as an agent-side `--plan`.
9. **Agent setup.** Recommend: `fallow` skill in `.agents/skills` with the repo's symlinks, pinned bunx MCP, no
   agent commit gate, no fallow-written AGENTS.md block. Deny `fix_apply` and `submit_feedback` over MCP.
10. **Type-aware.** Recommend local opt-in only (it fixed real FPs but covered 8/26 projects); not in CI.
11. **Telemetry.** Already off by default; recommend also setting `FALLOW_TELEMETRY_DISABLED=1` in the workflow and
    MCP env, and leaving Impact disabled.
12. **Action pinning.** Recommend the SHA pin above and the CLI version from the root catalog, bumped by the
    repo's own `deps update`.

## What I did not verify
- The Action and the draft workflow did not run on GitHub; the no-`bun install` claim is from `doctor`, not CI.
- Mutation runs, similar-code, runtime coverage, the agent gate hook and `fallow fix` were not executed.
- The 612 private type leaks, most of the 161 health findings and most remaining cycles were not triaged.
- Website pages other than runtime-coverage, badges, MCP and agent-skills were not fetched; local source/docs
  covered the rest.
