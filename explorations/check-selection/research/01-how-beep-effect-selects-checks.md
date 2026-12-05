---
type: Research
title: "How beep-effect selects checks"
description: "How beep-effect's yeet commands, change classifier and GitHub workflows decide which checks run for a change, read from the code at one commit, with its measured results and its weak points."
---

# How beep-effect selects checks

Read at beep-effect commit `aad74bf165beb46cf6039d5a4b9797cd85338849` (main, 2026-12-05 06:25 -0600), on 2026-12-05.
Paths are relative to the beep-effect root. "Verified in source" means the claim was read in code or workflow YAML at
that commit; "document only" means it comes from a goal or exploration packet and was not traced into code.

## Summary

There is no single selector. Checks are narrowed at five layers, each with its own rule set:

1. A **path-pattern change profile** (`beep ci change-profile`) sets `docs_only`, `goals_only` and six per-lane
   `<lane>_relevant` booleans from regexes over the PR diff. GitHub job-level `if:` guards read them.
2. A **heavy admission** step decides whether the self-hosted heavy lanes run at all (`run`, `skip-satisfied`,
   `hold`), driven by a `ready-for-heavy` label, plus job-level `lane_skips` and `route_skips`.
3. A **verification route** classifies the diff into typed change atoms and intersects them with a per-lane
   footprint. Today it skips exactly one thing: `build` and `check` on packet-markdown-only heads.
4. **Turbo `--affected`** (via `TURBO_SCM_BASE`) narrows package selection inside each lane on pull requests, plus a
   Test Plan job that allocates only the test partitions with selected tasks.
5. The **Turbo cache**, local and a self-hosted remote (Cloudflare Worker over R2), replays unchanged tasks; main
   pushes are the only CI writer.

Locally, `yeet` runs the same lane commands (`beep ci lane <id>`) with `--affected --base origin/main`, so local and
hosted proofs share one argv. CI does not trust local results: no workflow reads a local receipt. Local receipts gate
only the agent's own actions (opening a PR ready, flipping a draft).

## 1. `yeet verify` and `yeet publish`

### Where they live (verified in source)

- Command definitions: `packages/tooling/tool/cli/src/commands/Yeet/Yeet.command.ts` (verify at line 1206, publish at
  1214, open at 1222, bare `yeet` at 1699).
- Plan builder: `Yeet/internal/Planner.ts` (`stepsForMode` at line 994, `publishSteps` at 965).
- Executor: `Yeet/internal/Handler.ts` (`runPlanExecution` at line 2866, `runYeet` at 3178).
- Proof tiers map to `beep quality github-checks <surface>`: `internal/repo-run/RepoRun.proofs.ts` lines 125-159
  (`cheap-gates`, `pre-push`, `review-fix`, `quality`).
- Lane lists: `commands/Quality/internal/GithubChecks.ts` (`githubCheckPrePushLanes` at 633, `githubCheckCheapGateLanes`
  at 678).

The Yeet directory alone is about 97,000 lines of TypeScript; `commands/Ci` is about 49,000 and `commands/Quality`
about 44,000.

### `yeet verify`, step by step (verified in source)

`stepsForMode("verify")` (Planner.ts 1001-1009) builds:

1. `advisory:01-fallow-feedback`: an advisory Fallow pass that never blocks.
2. With the default tier `full`: the **cheap-gates** step (`beep quality github-checks cheap-gates --collect-all`), then
   the **pre-push** step (`beep quality github-checks pre-push`). With `--tier cheap-gates` or `review-fix`, that one
   step only. With `--ci-parity`, instead one step `beep ci local --affected --base <base>` under a CI posture
   environment (`CI=true`, secrets blanked, remote Turbo cache off; `CI_PARITY_POSTURE_ENV`, Planner.ts 449-467).
3. On the full tier, a head-install preflight.

Before any of that, `runPlanExecution` runs a `prepare` phase and a `feedback` phase (Handler.ts 2940-2957); for
verify both are empty unless the mode is `repair`. The full tier runs under a "full proof coordinator", a local
admission scheduler that limits concurrent heavy proofs on the workstation (Handler.ts 2981-2986).

The **cheap-gates tier** is about 20 whole-repo policy lanes in one `preflight` wave: version sync, cache policy,
goals index, atlas, observability catalog, catalog usage, tsconfig sync, Effect import laws, Markdown fence laws and
similar (GithubChecks.ts 678 onward). Most are Turbo root tasks, so they replay from cache when inputs are unchanged.

The **pre-push tier** is 32 lanes on a branch (31 on main; GithubChecks.ts 624): changeset status, nine repo-sanity
lanes, fourteen quality lanes (build, lint, lint-policy, check, jsdoc-ratchet, docgen, doctest, coverage, codegen,
commitlint, desktop-ipc, test-unit, test-integration, storybook), three Fallow lanes and four external lanes (secrets,
security, SAST, Nix). Each quality lane is `beep ci lane <id>` built by `ciLaneDispatchStep` with
`PRE_PUSH_CI_LANE_PLAN = { affected: true, base: "origin/main" }` (GithubChecks.ts 74-81). So the local proof scopes by
Turbo `--affected` against the merge base, exactly as a PR run does.

Lanes run in waves (`preflight`, `heavy`, `test`, `documentation`), cheapest-failing first; lanes that share `dist/` or
the Turbo cache are marked `exclusive` and run alone (GithubChecks.ts 145-189). Wave width comes from a detected
hardware profile.

**What is skipped locally.** No path-pattern profile and no verification route is applied to `yeet verify`; every
lane runs, and narrowing comes only from `--affected` inside a lane and from cache hits. Exact-match lane proof reuse
exists: a lane passed in the same attempt with the same command digest and environment identity (posture variables,
virtual tree SHA, base commit, Bun/Node/platform) is not re-run by the parity battery (`Yeet/internal/ParityReuse.ts`
header; `Quality/internal/LaneProofReuse.ts`). `--merged` runs the whole proof on a throwaway worktree of the merge
preview with the merged lockfile installed (Handler.ts 3098-3142); the local-proof-under-ten packet records it as
"supported and dormant", unused since 2026-10-05 (document only).

### `yeet publish`, step by step (verified in source)

The default is **push-first** (`pushFirstPublishSteps`, Planner.ts 943-954):

1. advisory Fallow feedback;
2. `git commit -m <conventional message>`;
3. the **cheap-gates** tier only;
4. head-install preflight;
5. `git push`;
6. open the PR (ready unless `--draft`), add the `ready-for-heavy` label unless draft, stamp the provenance footer;
7. submit a detached readiness monitor (`yeet monitor --until-ready --detach`).

Opening the PR **ready** requires a passing `yeet final-check` receipt for the head (`Yeet/internal/OpenReady.ts`,
`ReadyGate.ts`); without one, the hook refuses and the agent must use `--draft`. `--prove-first` restores the older
shape: commit, cheap-gates, full pre-push, CI-parity battery, then push (Planner.ts 927-937). `yeet open` pushes and
opens with no local gate at all, for saturated machines (Planner.ts 960-963).

### The receipt: `yeet final-check` (verified in source)

`Yeet/internal/FinalCheck.ts` (header lines 1-36) replays, scoped to the diff, the hosted gate families that the
push-first cheap tier skips: `expectation-rewrite`, `cheap-gates`, `lint-policy`, `lint`, `repo-sanity`, `check`,
`docgen`, `doctest`, `fallow`, `coverage` (`FinalCheck.schemas.ts` 41-52). Each gate runs through the same
`beep ci lane <id>` argv as hosted CI, narrowed with Turbo `--affected`. A full run writes
`.beep/yeet/final-check/<head>.json`, versioned `yeet-final-check/v2` with a gate-set digest, so a receipt from an
older gate set is refused. A gate that cannot run locally may be skipped only with `--skip <gate>=<reason>`, and the
reason must appear in the PR body. The final-check also applies the verification route per gate
(`planFinalCheckRoute`, FinalCheck.ts ~296-372) and records **shadow-skips**: a gate the route would skip under a
shadow refinement still runs, and if it fails, a P0 inbox row names the refinement (FinalCheck.ts ~1489-1531).

The header states why it exists: on 2026-10-23/24, push-first let lanes call PRs final that then turned `main` red on
gates only hosted CI ran (#2186, #2187, #2189, #2197, #2207, #2208, #2215, #2221).

### Does CI trust a local result?

No (verified in source). `rg` over `.github/workflows/` finds no read of a yeet or final-check receipt. Every required
context is produced by hosted jobs. The design rule is "publish predicts; hosted proves": local narrowing may cost one
extra hosted red but never a stale green on `main` (`explorations/ten-minute-certainty/BRIEF.md` line 53, document).

## 2. The classifiers and their data model

There are three classifiers in live use, plus scope logic inside lanes. The route-soundness-repair packet counted
"seven path classifiers" before ROUT-07 began merging them into one registry (document only).

### 2a. The change profile: regex rows (verified in source)

- Data: `packages/tooling/tool/cli/src/commands/Ci/CiOperational.patterns.json`, a generated projection of
  `ciOperationalPatterns` (`CiOperational.schemas.ts` line 518), kept in sync by `beep ci patterns --check`.
- Logic: `changeProfile` in `RoutePlanRegistry.service.ts` lines 58-81.
- Command: `beep ci change-profile` (`CiBootstrap.command.ts` 44; `CiOperational.service.ts` 342-370).

| Output | Rule |
| --- | --- |
| `goals_only` | diff non-empty and every path matches the `goals` regex (packet prose files only) |
| `docs_only` | diff non-empty, no path matches `codeRoots`, every path matches `goals` or `docs` |
| `desktop_rust_relevant` | any path matches `desktop` |
| `<lane>_relevant` for codegen, ecosystem, nix, desktop_ipc, sast, security | any path matches `lanes[<lane>]`; a lane with no row is always relevant |

`docs` is `^docs/`, `^goals/[^/]+/`, `^explorations/`, `^research/`, `.changeset/*.md` or any `.md`. `codeRoots` is
any path under `packages|apps|infra`, any JS/TS file, every ecosystem's manifest and lockfile names, tsconfig, turbo,
biome, `AGENTS.md`, and a hand-kept list of goal and exploration files that tests or tooling read (the ROUT-03
"executed consumers" rows). Every lane row also includes the CI machinery itself (`CiLane.ts`, `CiOperational*`,
`check.yml`, the setup actions), so editing the selector re-selects the lanes it governs.

Safety rules (verified in source, `CiOperational.service.ts`):

- Only `pull_request` events are scoped. A push, a schedule or a dispatch gets `fullProfile` (lines 82-94, 352-360).
- The diff is `git diff --name-only --no-renames base...head` on the pinned PR SHAs; renames list both sides.
  Any git failure yields `None`, which keeps every profile active (172-197), with a logged line (78-80).
- Paths stay C-quoted, so an unusual byte never matches a docs pattern and keeps code lanes on (comment at 180-182).
- **Self-modification:** the pattern file is read from the PR's **base** commit, not the head (`readBaseCiPatterns`,
  228-256). A base without the file uses the compiled-in patterns; an unreadable or undecodable one keeps every
  profile active. A pattern change takes effect only after it merges.
- The classifier runs from a **prebuilt, checksum-pinned binary** built only from main (`fetch-beep-ci` action,
  `beep-ci-binary.yml` header), so a PR cannot change the code that classifies it. Workflow guards read
  `!= 'false'`, so an older binary that emits no value for a new lane runs that lane (`check.yml` lines 40-41).

### 2b. Heavy admission (verified in source, `Ci/HeavyAdmission.ts`)

`decideHeavyAdmission` (line 368) returns `run` when an admission source exists (the `ready-for-heavy` label on a
same-repo PR, a merge group, or a main push), `skip-satisfied` when the PR diff is docs-only under
`heavyDocsOnlyPattern` (`CiOperational.schemas.ts` 617), else `hold` (`verdictFor`, 328). `decideHeavyLaneSkips`
(769) adds `lane_skips`: every heavy lane on a goals-only PR, and Docgen when no path matches
`(^apps/|^packages/|/docgen\.json$|\.(ts|tsx|mts|cts|md)$)` (700). Every read is wrapped in `failOpenWithin` with a
three-minute timeout whose fallback is "every heavy lane runs".

### 2c. The verification route: typed atoms and lane footprints (verified in source)

- Atom kinds (`Route.schemas.ts` 44-73), 28 values: `src:module`, `src:test`, `src:story`, `src:generated`,
  `pkg:dep-version`, `pkg:dep-added`, `pkg:dep-removed`, `pkg:script`, `pkg:exports`, `pkg:catalog`,
  `pkg:manifest-other`, `cfg:turbo`, `cfg:tsconfig`, `cfg:biome`, `cfg:lint-rules`, `cfg:vitest`, `cfg:workflow`,
  `cfg:baseline`, `docs:markdown`, `packet`, `packet:data`, `lockfile`, `toolchain-pin`, `env`, `scratchpad`,
  `asset`, `commits`, `unknown`.
- Classifier: `RouteClassify.ts`. Path atoms come from an ordered first-match rule list (`PATH_RULES`, line 276);
  `package.json` is diffed field by field into the `pkg:*` kinds (`classifyChangedPaths`, 821). Anything unmatched is
  `unknown`. Every head also carries a `commits` atom, because commitlint reads messages even when the tree is
  unchanged.
- Footprints: `ROUTE_FOOTPRINTS` (`RouteFootprints.ts` 128), one per lane id (24 lanes), each with the atom kinds that
  select it, a propagation class (`none`, `reverse-deps`, `covered-pkgs`) and an `external` flag. **Every footprint
  starts as all 28 kinds.** Kinds are removed only by a named `RouteRefinement` with mutation fixtures and replay
  evidence (`ROUTE_REFINEMENTS`, line 60).
- Today there is one refinement, `packet-markdown-out-of-build-check`, `enforced`: `packet` and `commits` atoms no
  longer select `build` and `check`.
- `security` is `external` (osv-scanner reads a live advisory feed), so it is selected for every change.
- Decision: a lane is `selected` if any atom's kind is in its footprint; otherwise `skipped` if every responsible
  refinement is enforced and not revoked, else `shadow-skipped` (`routeLaneDecision`, 346). A refinement can be
  revoked without a code change by listing it in `standards/verification-route.sentinel.json`, read from the PR
  head (currently `{"revoked": []}`).
- Hosted use: Heavy Admission computes the route against `git merge-base origin/<base> HEAD`, keeps only heavy lanes,
  and emits `route_skips` and a JSON receipt with the footprint digest and atom counts (`readHeavyAdmissionRoute`,
  627). Any failure or a receipt over 8 KiB gives `route-unavailable`, and nothing is skipped.

### Change kinds by lanes (hosted pull request, as built)

"Run" means the job starts; inside it, Turbo `--affected` and the cache still narrow the work. Commitlint and Secret
Scanning have no job-level guard (verified in source) and run for every change, docs-only included; they are left out
of the table.

| Change | Repo Sanity | Docs Policy | Lint, Test Unit, Test Integration, Property, Fallow, JSDoc, Labs | Codegen, Ecosystem, Nix, SAST, Security, Desktop IPC | Heavy: Check, Build, Docgen, Doctest, Lint Policy |
| --- | --- | --- | --- | --- | --- |
| Goal packet prose only (`goals_only`) | short docs path | runs | skipped (shards not allocated) | skipped | skipped (`lane_skips`) |
| Docs only (`docs_only`: `.md`, `docs/`, packets) | short docs path | runs | skipped | skipped | `skip-satisfied`: all report skipped |
| Packet Markdown only, but not `docs_only` by regex (rare: such heads are almost always docs-only already) | full | no | run | per `<lane>_relevant` | Build and Check route-skipped; others run if labelled |
| Code under `packages/` or `apps/` | full | no | run, test partitions planned by `--affected` | per `<lane>_relevant` regex | run only with `ready-for-heavy`; Docgen skipped if no docgen-relevant path |
| Lockfile or `package.json` | full | no | run | Security, SAST, Codegen relevant | run if labelled |
| `CiOperational*`, `CiLane.ts`, `check.yml` | full | no | run | all relevant | run if labelled |
| Unreadable diff or patterns | full | no | run | all relevant | every lane runs |
| Push to `main` | full, unscoped | no | run, every partition, cache write | all | all, unscoped |

### 2d. Inside a lane: Turbo `--affected` and the test plan (verified in source)

- Lanes with Turbo shape flags pass `--affected --base` on PRs and set `TURBO_SCM_BASE` (`CiLane.ts` 423, 1404, 1654).
  Push runs are unscoped and are the cache writers (`CiLane.ts` 441-444, 632).
- The **Test Plan** job (`check.yml` 898-1092) re-runs the change profile and, on non-docs PRs, plans Test Unit and
  Test Integration partitions with `beep ci lane test-unit --plan-partitions --affected --event-base`. Only
  partitions with selected tasks get a runner. Each allocated partition re-derives the plan and fails if the plan
  left out a partition with selected tasks (comment at 880-889).
- Coverage scope and lint-policy scope have their own path tables in the RoutePlan registry
  (`RoutePlanRegistry.service.ts` 114-196): global coverage inputs that force a full run, no-op prefixes
  (`docs/`, `goals/`, `explorations/`, `.changeset/`, root prose), and ordered lint-policy triggers.
- Docgen computes `none`, `affected` or `full` itself from the diff (`CiLane.ts` 562). Storybook probes
  `turbo run storybook:build --affected --dry-run=json` and skips when nothing is selected (`CiLane.ts` 719).

## 3. CI workflows

### Job graph of `check.yml` (verified in source, 2,832 lines)

Triggers: `pull_request` to main and `push` to main; **no `merge_group`** (line 3-10). Concurrency is one group per
ref, cancelling in progress only on PRs (12-14).

1. `change-profile` (35-66): sparse checkout of two files, fetch the pinned binary, classify. No `bun install`.
2. `admission` (104-196): skipped on same-repo docs-only PRs; otherwise installs and runs `beep ci admission`, and
   cancels superseded Heavy Admit runs for older heads.
3. `heavy` (198-225): calls `heavy.yml@main` when the verdict is `run` or `skip-satisfied` (with `admitted: false`),
   or when admission was skipped for docs-only. On `hold` the caller is skipped, no `Heavy / *` check exists, and
   the ruleset keeps the PR blocked.
4. `verify` / Repo Sanity (231-458) and `docs-policy` (469-523).
5. `test-plan` (898), then sharded `lint-shard`, `test-unit-shard`, `test-integration-shard`, `property-laws-shard`,
   with `test-unit-overflow` routing partitions to `shard-overflow.yml` on self-hosted VMs.
6. Single-job lanes: `ecosystem`, `codegen`, `labs`, `coverage-regression`, `professional-desktop-ipc-stdio`,
   `fallow-advisory`, `jsdoc-ratchet`, `commitlint`, `secrets`, `security`, `nix`, `sast`.

Job-level skips use `needs.change-profile.outputs.*` before a runner is allocated (for example `ecosystem` at 530,
`codegen` at 543, `professional-desktop-ipc-stdio` at 1783). Lanes that cannot be skipped at job level compute a
`lane-gate` step and skip their body with an explicit "Skipping" line (257-329, 449-451).

### How a skipped job satisfies a required check (verified in source)

GitHub counts a `skipped` check run as passing for a required context. The repository uses this in two ways:

- **Aggregate jobs with an inverted guard.** `Lint` (862-878), `Test Unit` (1337-1383), `Test Integration`
  (1530-1552) and `Property Laws` (2080-2097) run only when the expected state is **not** met, and then fail. When
  every shard passed, or the diff is docs-only and no shard was allocated, the aggregate is skipped and reads green.
  A missing or failed `change-profile` makes the aggregate run and fail. Per the ci-lane-economics plan, this
  "aggregate that takes no runner" landed as #3258 (document only).
- **Literal job names in `heavy.yml`.** Each heavy lane has a literal `name`, so a job-level `if` false still emits
  `Heavy / <lane>` as skipped (`heavy.yml` 6-15). Dynamic matrix names cannot do this (probe #1164, document only).

Required contexts (`standards/branch-protection-contexts.json`, ruleset 10240248, captured 2026-10-27): Codegen Drift,
Commitlint, Heavy / Check, Heavy / Docgen, Heavy / Doctest, Heavy / Test Integration, JSDoc Ratchet, Lint, Nix Shell,
Professional Desktop IPC Stdio, Repo Sanity, SAST, Secret Scanning, Security, Test Unit. `strict` (branch up to date)
is false. Lint Policy, Coverage Regression, Property Laws and Fallow are not required; Yeet's own merge gate demands
them ("Yeet-mergeable").

### Heavy pool, labels and re-reporting (verified in source)

- `heavy.yml` jobs run on `beep-fleet-heavy`, self-hosted EC2 Spot runners; the cap is 5
  (`Ci/FleetPoolCaps.generated.ts`), raised from 2 by operator ruling on 2026-11-29 (document only). The overflow
  pool `beep-fleet-overflow` caps at 48 VMs.
- The `ready-for-heavy` label starts `heavy-admit.yml`, which runs only admission and the heavy matrix, so labelling
  never cancels tier 1. If a later label arrives on a head whose heavy lanes already passed with the same
  `heavy.yml` blob, it calls `heavy.yml` with `admitted: false` to re-report the lanes as skipped in the newest
  check suite (header, lines 1-38). This exists because the ruleset reads only the newest run's suite per workflow
  and event (#3133).
- `heavy.yml` is always called as `@main`, so a PR's own edit to it never runs on that PR. Lint Policy waits on
  Check, Docgen and Doctest so required lanes get the pool first.

### Remote Turbo cache (verified in the standard, partly in source)

`standards/turbo-remote-cache.md`: a Cloudflare Worker serving `/v8/artifacts` over R2, one token per principal,
read or write. Main pushes write (`ci-main`), same-repo PRs read (`ci-pr`), forks are local-only, workstations read by
default. `resolveTurboCachePlan` (`repo-cli-kit/src/cli/TurboCache.ts`) fails closed to `--cache=local:rw` when any
credential is missing. In `setup-monorepo-ci` the mode is `local:rw,remote:rw` on push and `local:rw,remote:r`
otherwise (line 344, verified). `cache-warm.yml` re-warms on the 1st and 15th because R2 expires artifacts at 30 days.
No aggregate hit rate is recorded anywhere I found.

### Main vs PR vs nightly (verified in source)

- PR: scoped by profile, route, `--affected`, partition plan; heavy only with the label.
- Main push: full profile, every partition (grouped into legs by `CiPushLegs.ts`), unscoped lanes, cache writes; one
  concurrency group, so a later merge replaces a pending main run.
- Nightly: `certainty-nightly.yml` scores the previous UTC day (`beep ci certainty`), and `property-laws-nightly.yml`
  rotates seeds. `beep-ci-binary.yml` rebuilds the binary on main when its import-closure digest changes and opens a
  pin-bump PR.

### Merge queue

None is active. `check.yml` has no `merge_group` trigger, although `HeavyAdmissionSource` already knows a
`merge-group` source. The merge queue is a gated candidate (`merge-queue-activation`, in
`explorations/github-merge-queue`, document only). The agent merge path is `yeet merge-gate`
(`Yeet/internal/MergeGate.ts`), which re-reads the pinned head, judges each required context on the newest suite
(including shadowed copies), predicts and lints the squash message, and squash-merges.

## 4. The packets

| Packet | Decided | Built | Measured | Open |
| --- | --- | --- | --- | --- |
| `goals/time-to-certainty` | Parent program; tiers, label-gated heavy (B8, ruling 51), wave order | push-first publish, heavy-admit | | Closed 2026-11-13 as superseded by ten-minute-certainty |
| `explorations/ten-minute-certainty` | Target is p95 push to every required context green on code heads; publish predicts, hosted proves; eight soundness repairs first | six child goals | Baseline: code heads p50 48.5, p95 124.5 min, 2 of 27 under 10; docs heads p95 4.0 min; local publish p50 4 / p95 11.6, verify p50 14.5 / p95 57; 42% of PR runner-minutes on superseded heads; main verdict rate 13% | Own projection: p95 70-115 min without more capacity |
| `explorations/verification-route` → `goals/verification-route` | Lane selection by change kind; footprint record as code with fixtures, no ontology; replay is the admission gate | atoms, footprints, `beep ci route plan/census/replay`, one enforced refinement, route skips | Replay over 5,083 heads: recall 100%, 242 lane runs skipped (121 heads, 2.4%), 0 skipped reds. 33.55% of atoms `unknown` | Completed-retained; further refinements ranked but not landed |
| `goals/route-soundness-repair` | Every repair widens selection | ROUT-03 consumer census, PERIH-10 base-ref patterns, YEET-08 receipt v2, COVE-02, docs-policy job, RoutePlan registry (#3687) | | Active: TEST-10 (`@beep/glob` setup closure, 127 of 200 test tasks miss it), COVE-03/04/08 open |
| `goals/heavy-pool-diet` | Cheaper heavy lanes, skips at job level before Spot boot | HOST-06 `lane_skips`, LINT-01/04/05, PERIH-11 binary pin-bump | Targets: Lint Policy p95 at most 9 min, heavy slot-min down 20% | Active; P2 verification pending |
| `goals/ci-lane-economics` | Every required wait p95 under 20 min at 15-20 active branches | partition plan, overflow pool, inverted aggregates | Window 6 (2026-11-26 to 12-03) denied: all 15 required waits breach, 23m25s to 52m38s, every duration passes (longest Docgen 16m36s) | Active; window 7 measures main merge pacing |
| `goals/certainty-scorecard` | Scorecard counts red, held and partial heads as misses | `beep ci certainty`, `certainty-nightly.yml` | Nightly SLO p50 12.5 to 37.2 min; p95 "not-attained" on most nights; main verdict rate 47-100% | Completed-retained |
| `explorations/beep-ci-operational-ontology` | OWL model of verification to compute the fastest pipeline | S7 engine, CQ suite (archived goal) | | Its gate never fired; verification-route ruled against using it |
| `goals/turborepo-quality-cache-adoption` | Cache hits as trusted quality evidence | | | Paused 2026-11-13 behind cache-trust work |

All rows are document only except where section 2 or 3 traced the built part into code.

## 5. Evidence of how well it works

`gh run list --workflow check.yml --event pull_request --status success --limit 60` (runs created 2026-11-29 to
2026-12-05; wall time is `updatedAt - createdAt`, and includes the heavy reusable workflow when admitted):

| Class | n | Median | Other |
| --- | ---: | ---: | --- |
| Titles starting `docs` | 10 | 6.1 min | packet-only PRs 4-6 min; max 22 min (a "docs" title that touched code) |
| Everything else | 50 | 21.0 min | p90 37.5 min, max 63.5 min |

The certainty nightly (`goals/certainty-scorecard/history/certainty-nightly.md`) gives the SLO statistic, misses
counted: p50 between 12.5 and 37.2 min per day, p95 attained on only two of ten recorded days (16.0 and 85.7 min).
Window 6 of ci-lane-economics shows lane bodies are short (duration p95 0m37s to 16m36s) and **waiting** is the
cost: PR waits breach only on the heavy lanes (Check 43m38s, Docgen 48m08s, Doctest 42m58s p95), while main-push
waits breach on every lane (48 to 72 min) because main runs queue in one concurrency group behind heavy lanes.

So the selection works for prose: a docs-only PR returns in 4-6 minutes. For code it removes waste but does not set
the wall time. The heavy pool, label admission and queue position do.

## 6. Weak points and lessons

**Incidents where narrowing let a red through (document only, from packet records):**

- #2999 made every `goals/<slug>/` file docs-only, but tests and scripts read files there, and since #2935 knowledge
  gates ran on no hosted lane for docs-only PRs. Two confirmed escapes (run 39753415111, #2909). Repaired by a
  consumer census in `codeRoots` and the Docs Policy job (ten-minute-certainty D8).
- Push-first publish let eight PRs be called final that turned main red on hosted-only gates (2026-10-23/24); the
  answer was `yeet final-check` and its receipt.
- Stale generated catalog shards reached main through package-scoped local checks (#2522, #2526, #2540), fixed with
  pre-commit hooks (`lefthook.yml` comment).
- A Turbo input gap: 127 of 200 test tasks do not key on `@beep/glob`, which `vitest.setup.ts` imports, so a glob
  edit replays cached greens (TEST-10, still open). Cache keys are a selector too.
- A head whose tree equals its merge base produced no atoms and selected nothing; commitlint still needed to run. The
  route's first replay showed 97.92% recall and one skipped red before `commits` and `external` were modelled.
- Before PERIH-10, a PR could widen the `docs` regex and classify itself docs-only.
- A later label run that skipped hid earlier `Heavy / *` results, because the ruleset reads only the newest suite
  (#3133); fixed by re-reporting.

**Structural weak points (verified in source unless noted):**

- Three overlapping classifiers with different vocabularies: regex profile, heavy docs-only and docgen regexes, and
  typed route atoms, plus coverage and lint-policy path tables. ROUT-07 exists because they disagreed.
- The typed route enforces one refinement. Its measured saving is 2.4% of heads skipping two lanes, and on hosted
  pull requests those heads are mostly docs-only by regex already, so the heavy lanes were skip-satisfied anyway (my
  reading of the two rules, not a measured overlap). The real hosted savings come from the coarse regex profile; the
  route matters more inside `yeet final-check`.
- `security` is external and runs always; doctest always runs its full fleet (`CiLane.ts` 573).
- Heavy lanes need a label. Without it, required contexts are absent and the PR waits; with it, the five-slot pool
  queues. Main gets a verdict on 47-100% of commits only after banning manual cancels.
- About 208,000 lines of TypeScript implement Yeet, CI lanes, quality batteries and the repo-run scheduler, with
  dozens of packets and decisions around them. Inline bash in `check.yml` still carries lane-gate logic.
- Local `yeet verify` runs every lane and relies on `--affected` and cache; its p95 was 57 min at baseline.

## What a sibling repository should take, and what it should not

**Take:**

1. One lane command per check (`<cli> ci lane <id>`), run identically by the local proof and by CI, with
   `--affected --base <merge-base>` on PRs and unscoped on main.
2. A change profile computed once by a fast job before install, emitted as job outputs, read by job-level `if:` so
   no runner boots for a skipped lane. Default every unknown, unreadable or absent value to "run".
3. Pattern data read from the **base** commit and a classifier binary built from main, so a PR cannot narrow its own
   checks.
4. Required contexts produced by aggregate jobs with an inverted guard, so "skipped" means "all shards passed or none
   were needed", and a missing profile fails.
5. Lane rows that include the CI machinery's own files, so an edit to the selector re-runs what it governs.
6. Main pushes run everything, write the cache and never get cancelled; PRs read the cache.
7. A replay corpus of past heads to admit any narrowing rule: zero skipped reds over the corpus, plus mutation
   fixtures, before a rule is enforced; a shadow mode that runs the check anyway and reports what the rule would have
   missed.
8. A daily scorecard of push-to-all-required-green with red and held heads counted as misses.

**Do not take:**

1. Several classifiers with separate vocabularies. Start with one registry of path rules and one table of change
   kinds by checks.
2. A typed atom taxonomy of 28 kinds when its enforced saving is two lanes on 2.4% of heads. A short regex profile
   gave most of the measurable savings.
3. Label-gated heavy lanes and a separate admission workflow, unless the repository truly has a scarce pool; they
   cost more wall time than they save.
4. Local receipts that nobody in CI reads. If local proof is kept, keep it as advice to the agent, or have CI consume
   it with a verified digest; do not build both.
5. Selector logic in inline workflow bash.
6. A single main concurrency group that lets later merges replace pending main runs; prefer a merge queue so every
   merged commit has a verdict.
