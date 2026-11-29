---
type: Plan
title: "fallow, plan"
description: The steps of the fallow goal in two pull requests, their status, and the numbers measured along the way.
from: explorations/fallow
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/fallow/BRIEF.md) holds the sketch.
Status is `todo`, `doing` or `done`. Pull request 1 (#138, merged) was built on the branch `explore/fallow`; pull
request 2 is the branch `fallow/gate`, which merges the lanes `fallow/sweep`, `fallow/cycles-catalog`,
`fallow/cycles-review` and `fallow/type-aware` onto main at `975628d2`.

| # | Step | PR | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Pin `fallow` and `fallow-similar-code` 3.51.0 in the root catalog | 1 | nothing | done |
| 2 | `.fallowrc.jsonc` from research 01 §9, without its two package ignores; re-measure | 1 | 1 | done ("Measured" below) |
| 3 | Skills in `.agents/skills` with links; MCP server in `.mcp.json` and `.codex/config.toml`; a row in `docs/agents.md` | 1 | 1 | done |
| 4 | `fallow.yml` on pull requests, advisory: the audit in fallow's comment and check run; the security candidates in a sticky comment the workflow writes, since the Action posts none for `security` | 1 | 2 | done: on #138 the audit's comment and check run and the security comment posted, and the run passed (49 s) |
| 5 | Nightly mutation and similar-code jobs (in `fallow.yml`, not `proofs-nightly.yml`, which opens an issue on a failure); time one run of each | 1 | 2 | done: the `workflow_dispatch` run 46274820352 is timed below ("Nightly, on CI") |
| 6 | Badge job and `badges` branch; README link | 1 | 2 | done: the `badges` branch holds `health.svg`, and the README shows it |
| 7 | Delete the confirmed-unused files and dependencies | 2 | PR 1 merged | done (`fallow/sweep`): `dead-code` reports 0 unused files and dependencies, 0 unlisted dependencies and binaries |
| 8 | Break the value cycles; allow `Otlp` ↔ `Telemetry` with its reason | 2 | PR 1 merged | done (`fallow/cycles-catalog`, `fallow/cycles-review`): `architecture --cycles` reports 0; the 24 of catalog web and the 5 of review were broken by moving code down, none hidden behind `import()` or a type-only import |
| 9 | Type-aware coverage: all 26 projects; `type-aware-require` in the Action | 2 | PR 1 merged | held on decision 14: no blocking diagnostic in any of the 64 projects; 56 complete, 8 unavailable from fallow's abstentions; `type-aware-require` is not added, since those abstentions leave the run partial ("Type-aware coverage" below) |
| 10 | Gate on new dead code, dependency and cycle findings | 2 | 7 and 8 | done: `fail-on-issues: true`; complexity and clones at `warn` ("The gate" below) |

Benjamin's: running `fallow similar-code setup --local` once on DankStation (decision 6), and decision 14.

## Measured

### Pull request 2, on `fallow/gate`

fallow 3.51.0 with `.fallowrc.jsonc` as committed, on the lanes merged onto main at `975628d2` (2026-11-29):

| Analysis | Pull request 1 | Pull request 2 |
| --- | --- | --- |
| `dead-code` issues | 61 | 22: 11 unused exports, 3 unused types, 3 unused class members, 1 unused namespace member, 1 unused component prop, 3 duplicate exports; no unused file, dependency, unlisted dependency or binary, and no cycle |
| `architecture --cycles` | 29 | 0 (`Otlp` ↔ `Telemetry` allowed) |
| `dupes` | 1.58 %, 129 clone groups | 1.62 %, 137 clone groups (main's own growth since) |
| `health --score` | 74.2 (B) | 87.6 (A); what is left is unit size (10) and coupling (2.4) |
| `doctor` | `ready` | `ready` |

The 22 left are exports, types and members, removed on touch (decision 11). main renamed `packages/*/model` to
`packages/*/domain` while the lanes ran; the type-aware list follows it, and the new law caught the six stale paths.

### The gate

`fallow audit --base origin/main`, `gate: new-only`. On this branch: verdict `warn`, exit 0 (one inherited dead-code
finding, 14 complexity findings, all inherited, one clone group introduced, which is a warning). 3 min 10 s on the
workstation with `--type-aware`, most of it building the base. With the gate's rules, a probe that adds an
export nothing imports (`usage/contract/src/internal/identity.ts`), an unused workspace dependency (`@beep/csv` in
`usage/contract`) and an import cycle (identity ↔ `ModelCall.payload.ts`) gives verdict `fail`, exit 1, three
findings introduced, the same with and without `--type-aware`. So the gate does not need type-aware analysis to catch
a new unused export. Complexity and clones introduced fail by default; the five rules
(`complexity-cyclomatic`, `-cognitive`, `-crap`, `-file-lines`, `introduced-clone-group`) at `warn` keep them
reports (decision 10). The security step runs when the audit fails.

On GitHub, the throwaway draft pull request #155 (the same probe, based on `fallow/gate`) failed the `Fallow audit`
check in 52 s: "Quality gate failed", 3 errors (`unused-export` `probeUnused`, `unused-dependency` `@beep/csv`,
`circular-dependency` `ModelCall.payload.ts` → `identity.ts`), and its security comment still posted. It was closed
unmerged and its branch deleted. On #151 itself the gated audit passed in 50 s.

### Nightly, on CI

The `workflow_dispatch` run 46274820352 (2026-11-29, on main before the rename):

| Job | Time | Result |
| --- | --- | --- |
| Mutation, `packages/catalog/model` | 50 min 23 s | 9,737 mutants; 6,702 answered before the 55-minute budget, 3,035 left for the next night: 2,507 killed, 1,153 survived, 2,988 with no test reaching them, 28 runtime errors; score 68.6 %, coverage 69.3 %. 5 baseline failures, as on the workstation |
| Mutation, `packages/usage/model` | 1 min 58 s | finished: all 209 mutants in 96 s (61 killed, 53 survived, 79 with no test, 15 pruned); score 53.9 % |
| Similar code | 12 min 25 s | 265 candidate pairs, the model downloaded and cached |

usage's run was short because the package is small, not because it failed: its report says complete, with no
baseline failure.

### Pull request 1

On the branch rebased onto main at `565dcaeb`, with `.fallowrc.jsonc` as committed (fallow 3.51.0, 2026-11-29):

| Analysis | Without config (research 01) | With config |
| --- | --- | --- |
| `dead-code` issues | 593 | 61: 1 unused file, 11 unused exports, 3 unused types, 5 unused dependencies, 2 unlisted, 2 unlisted binaries, 3 unused class members, 1 unused namespace member, 1 unused component prop, 3 duplicate exports, 29 cycles |
| `dupes` | 6.95 %, 309 clone groups | 1.58 %, 129 clone groups |
| `health --score` | 63.6 (C) | 74.2 (B); the largest penalties are cycles and unit size |
| `security` | 17 candidates | 17 candidates (the config does not scope them) |
| `audit --base origin/main` | | 28 s on the workstation; verdict `warn` |

The two package ignores of the draft were not needed: without them `packages/tooling/tool` still reports 4 findings,
so nothing was hidden. The warning they silenced, that `packages/*` also matches the folders `packages/foundation` and
`packages/tooling`, is silenced instead by naming those folders' absent `package.json` in `ignorePatterns`, which hides
no source; `fallow doctor` reports `ready`. `effect.schemaExportsAsTypes` was dropped: with `ignoreExportsUsedInFile`
it changed nothing (61 either way).

The skills are the pointer files `fallow agent install --harness codex --without mcp --without hooks --without guide`
writes. Each points at `node_modules/fallow/skills/`, so the skill always matches the pinned version. The MCP server
runs `node_modules/.bin/fallow-mcp` from the repository's root (`git rev-parse --show-toplevel`, so a session in a
subfolder finds it), the catalog's version with its companion, and answers `tools/list` with 45 tools.
In Claude Code, `fix_apply` and `submit_feedback` are denied in `.claude/settings.json`; in Codex they are in
`disabled_tools`.

### Mutation, a sample on the workstation

`fallow mutation --root packages/catalog/model --all --runner-project fast --reach-selection on --max-mutants 20
--setup-timeout 10m` ran for 406 s. Of 9,432 mutants it ran 20: 7 killed, 7 survived and 6 runtime errors (all on
`SheetLayout.rules.ts` lines 194 and 198); 2,970 have no test that reaches them. The default 120 s setup timeout is
too short: the first run of the fast suite under fallow's runner takes longer.

The run reports itself as partial. Its first run of the suite fails four tests of `StoryCoverage.test.ts` and one of
`WaitedRows.property.test.ts`, which pass under `bun run test`. `StoryCoverage` reads the model's story files from
disk, and fallow's copy does not hold them where the test looks. Until fallow's runner can see those files, its
mutation score for this package rests on a suite with five tests missing. The nightly job runs each package for at
most 55 minutes and keeps fallow's result cache between nights, so each night goes on to mutants not yet answered;
its report says the same.

### Type-aware coverage

`fallow dead-code --type-aware --format json --quiet` with `fallow-type-aware` 3.51.0 (TypeScript 7.0.2) and
`.fallowrc.jsonc` as committed, on `19d56dd9` with this step's commits (2026-11-29). A project is complete when
`_meta.type_aware.projects[].status` says so; `type-aware-require complete` asks more: every query complete, which
`_meta.type_aware.identity.completeness` sums up.

| Run | Projects | Complete | Blocking diagnostics | Queries complete / partial / unavailable |
| --- | --- | --- | --- | --- |
| Before: each file's project found by TypeScript | 9 | 3 | 3 | 2 / 8 / 7 |
| Every tsconfig named, before the patch | 64 | 52 | 10 | 2 / 9 / 6 |
| After: the patch, and every tsconfig named | 64 | 56 | 0 | 7 / 8 / 2 |

The 8 of 26 in research 01 was a run without the repository's config and with `private-type-leaks` on, which queries
every project; it is not the same measure. The run takes 14 to 20 s and 490 MB on the workstation. The same run with
the companion and TypeScript installed from npm, as the Action installs them (no `@effect/tsgo` patch on the
compiler), gives the same numbers, so the patched compiler is not a cause.

What stopped a project, and what was done:

1. **No project for most tests.** With no list, fallow asks TypeScript for the project of each file with a
   candidate. For the tests of most packages TypeScript gave an inferred project, since the nearest tsconfig.json
   holds only `src` and the test projects the root's tsconfig.json references were not found; an inferred project
   has a configuration error of its own (TS5096, `allowImportingTsExtensions` without `noEmit`), which is blocking.
   Which projects were checked also changed with the files asked about. Fixed in `.fallowrc.jsonc`:
   `typeAware.projects` names the 64 tsconfig files that compile files (all but the root's and the app's, which only
   reference others). fallow takes the list as paths, not globs, and a candidate in no listed project only counts
   as `no-project`, which fails nothing, so the list is held by a law: `bun run fallow-projects:check` (`beep laws
   fallow-projects`, in `bun run check`) fails when a tsconfig git would commit compiles files and is not named, and
   when a named path is no such tsconfig. A profile (`tsconfig.base.json`), a tsconfig that only references others
   (`"files": []` and no `include`) and one in a folder of fallow's `ignorePatterns` (the scratchpad) are left out.
2. **A type the Cloudflare SDK declares twice.** cloudflare 5.2.0, which wrangler pins, declares
   `FileFromPathOptions` twice in `_shims/index.d.ts` (TS2300, twice). `skipLibCheck` hides it from the type-check,
   but fallow counts every binding diagnostic, so it blocked the five projects that reach wrangler's types:
   `apps/inventory/tsconfig.node.json` and `tsconfig.test.json`, `apps/model/tsconfig.test.json`, and both projects of
   `packages/drivers/d1`. Fixed by a patch (`packages/patches/cloudflare`, docs/patches.md) with its own test; the
   SDK's 7.0.0 has no `_shims`.
3. **Owners not covered.** `incomplete-project-coverage` on the app's and the worker's projects and on
   `packages/catalog/contract` came from a candidate whose other owning project was blocked by 2. It went with it.

The 8 projects still not complete, and the 10 partial or unavailable queries, are fallow's checker abstaining on
single candidates, by its rules: an abstained candidate marks unavailable each owning project in which the sidecar
found its declaration, and any query that is not complete leaves the run partial.

| Candidate | What fallow says | Where it shows |
| --- | --- | --- |
| `SheetReader.warnings`, `.push`, `.finish` (`xlsx/src/internal/sheet.ts`) | used, so the finding goes; but `attached-comment` and `dynamic-member-access` | 3 queries |
| `AiSettings` (`apps/inventory/src/server/Settings.config.ts:83`) | `attached-comment` | the app's test and worker projects |
| `wasSignedIn` (`apps/inventory/src/web/lib/Actor.atoms.ts:21`) | `dynamic-behavior` | the app's and its web tests' projects |
| `Grid`, `Density` (`review/src/internal/ReviewGrid.tsx:40`, `export type { } from`) | `unknown-symbol`: found in the review package's 2 projects, not in the 4 others that own the file; `attached-comment` | both review projects |
| `instant` (`catalog/contract/src/internal/Described.ts:17`) | `unknown-symbol`: found in the 2 catalog-contract projects, not in the 10 others that own the file | both catalog-contract projects |
| `cases`, `isAnyOf` (`usage/model/src/Allowance/Allowance.state.ts:108`, `export const { ... } = State`) | `unknown-symbol`: found in none of the 11 projects that own the file | 2 queries unavailable, naming no project |

`attached-comment` is any comment in front of a declaration (the sidecar's `hasAttachedComment`). A doc comment on
an exported `const` belongs to the statement, not the declaration, so a documented constant does not abstain for
its comment (`textFile` and `Status` are checked completely here; `instant` abstains for the other reason, below); a
documented type, interface, function, class or class member always abstains.
Types and class members here are documented as a rule, so one documented unused type, or one used class member the
syntactic pass flags as `SheetReader`'s, leaves the run partial whatever else is fixed. Taking the comments off would
hide the question, not answer it.

`unknown-symbol` counts the owning projects in which the sidecar could not find the candidate's declaration. Here it
has two causes, read in the sidecar's source (3.51.0) and confirmed by asking its own backend, project by project,
whether the file is an external library's and whether the symbol is in the project's export index:

- **A file reached through a workspace package.** In a project that imports the file's package by name
  (`@inventory/catalog-contract/...`, resolved through the `node_modules/@inventory/` link), TypeScript marks the file
  as an external library's. The sidecar leaves such files out of a project's sources (`isProjectSource` in
  `semantic-identity.mjs`), so the export index a declaration is checked against (`projectExportIndex`) has no entry
  for the symbol in that project, and the lookup fails. That is the whole of `instant`'s abstention: a plain
  documented `export const`, found in the 2 catalog-contract projects and in none of the 10 others that own the file
  (the app's 4; catalog host, model and web, 2 each). It is `Grid`'s and `Density`'s too, not their type re-export:
  the re-export is found in the review package's own 2 projects and in none of the 4 that import the package (the
  app's app and web-test projects, catalog web's 2). The abstention is recorded on the projects that did find the
  declaration, which is why the package's own projects are the ones marked unavailable. Any candidate in a package
  that another package imports meets this, so it is a gap in fallow to report; the repository could only avoid it by
  changing how TypeScript resolves the workspace packages.
- **A destructured export.** The sidecar's index of declarations has no entry for a binding element (its
  `DECLARATION_KIND_RULES` names none), so `export const { guards, cases, isAnyOf } = State` is found in none of the
  11 projects that own the file, the package's own 2 included, though their export index holds `cases`. With no
  project resolving it, the query is unavailable and names no owning project.

So `type-aware-require` is not in the Action, and neither is `type-aware`: with the requirement, an audit whose
changed files hold one such candidate (a change to `sheet.ts` is enough) fails with nothing wrong in the change.
What step 9 needs is a change in fallow (these abstentions not counted against completeness, or a policy that
requires complete projects only), or another answer to decision 9 from Benjamin, such as `type-aware` without the
requirement: the refinement takes 4 false positives out of `dead-code` here (61 findings to 57: the three
`SheetReader` members and `TestApp`), and no project falls back silently any more, which was decision 9's reason
against turning it on alone.
