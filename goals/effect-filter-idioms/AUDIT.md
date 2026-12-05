---
type: Research
title: Effect filter audit coverage
description: Repository-wide census, links to the site inventories, deliberate exceptions and behavioral checks.
---

# Coverage

At `63467f26d`, `git ls-files` listed 6,701 entries. Of those, 3,078 had a TypeScript or JavaScript source suffix, including declaration files, tests and configuration. The partition counts were obtained from the NUL-delimited Git file list, by the first directory component and a suffix of ts, tsx, mts, cts, js, jsx, mjs or cjs.

| Scope | Files before exclusions | Owner |
| --- | ---: | --- |
| apps | 320 | Application and catalog audit |
| packages | 2,723 | Catalog, tooling and remaining package audits |
| Root configuration | 3 | Parent |
| scratchpad | 14 | Parent |
| .agents | 18 | Parent |

The parent checked paths and compound conditions, map and compact, filter-map, conditional flat-map and ordered Option, Result and regex branches across the last three rows. Markdown samples, SQL, shell and dependency archives cannot call these TypeScript APIs directly. The skill directory includes sixteen scripts and UI samples supplied by the design-taste-frontend and shadcn distributions, recorded in the [skill registry](../../.agents/skills/README.md).

## Root and scratchpad dispositions

| File and symbol | Decision | Reason |
| --- | --- | --- |
| scratchpad/experiments/ts-morph-probe/TsMorphProbe.ts, isOwnSource | Migrate to PathFilter | Git supplies root-relative paths. Include TypeScript in any src directory, retain dotfiles, exclude declaration files themselves and skip dependency trees. An ancestor folder named X.d.ts can still contain source. |
| Same file, packageDirs, projectConfigs and probe | Keep | Git interprets the package pathspec. Config references recurse and flatten multiple projects. A package's nested workspaces are literal names discovered at runtime. |
| scratchpad/experiments/documentation-site/Reference.rules.ts and ReferencePage.component.ts | Keep | Their flat maps expand modules, overloads and tags into multiple records or elements. They need the full expansion. |
| scratchpad/experiments/documentation-site/Highlight.rules.ts, highlighting tokens | Keep | The regex tests decide the token category. The branch consumes the original token. |
| .agents/skills/ontology-foundational-auditor/scripts/validate_artifacts.ts, runArgumentBoundary, comprehend, iso and pathlib adapter | Keep | Dispatch uses the schema union. Comprehension uses a private skip sentinel in a single callback pass. Date parsing preserves Python-specific errors and a consumed-character count. The path adapter implements foreign runtime semantics. |
| traits.ts, alchemy.run.ts and vitest.shared.ts | Keep | These configure a model, stack and test projects. Globs supplied to another tool must use its grammar. |

For isOwnSource, the new function agreed with the previous predicate on all 6,701 tracked paths, selecting 2,051. Nine additional inputs covered hidden files and ancestors, the root src directory, .tsx, declarations, a directory ending in .d.ts, node_modules at two depths, a wrong extension and a similarly named folder. This comparison exercised the selection that feeds the probe. The probe's full project-loading experiment was outside this parity check.

## Repository-wide reconciliation

Three GPT-6.2 Sol auditors ran concurrently at high reasoning effort after the trait files, skill and edit hook were in place. Their inventories cover [applications and catalog](AUDIT-APP-CATALOG.md), [tooling](AUDIT-TOOLING.md), and [all other packages](AUDIT-PACKAGES.md). The three source partitions contain 1,283, 644 and 1,116 JavaScript and TypeScript files respectively. The 35 root, scratchpad and skill files above complete the baseline of 3,078.

The integration scan parsed tracked JavaScript and TypeScript, including tests, with Oxc and counted calls on their repository namespace names. The first proposed-tree pass also read the new hook source. Quoted source in doc blocks and hook fixtures does not contribute calls. Counts measure code shape, and several columns can describe the same migration.

| Executable call shape | Audit base | Audited patch | Integration base | Integrated patch |
| --- | ---: | ---: | ---: | ---: |
| Direct `A.getSomes(A.map(...))` | 198 | 10 | 199 | 10 |
| `A.filterMap` | 95 | 328 | 95 | 329 |
| `Filter.fromPredicateOption` | 5 | 247 | 5 | 247 |
| `Match.whenFilter` | 0 | 16 | 0 | 16 |
| `PathFilter.select` | 0 | 5 | 0 | 5 |

The ten direct array exceptions are the public indexed `keepSome` implementation in Mapping (one call), reactive reads in LiveReview and ReviewDraft (two), independent reference models in ReviewFold and reviewModelFold (four), witness decoding in T3Witness (one), and ordered link diagnostics in DocSource (two). Record-shaped follow-up covered three draft readers; the tooling inventory covers two more record readers. Existing records or arrays of Options can still use their direct compaction operators.

Of the six starting examples, Git `recordsOf`, `SuggestionStore.list`, `dateReadings` and VersionSync standing docs migrated. The short HTTP `metOfReason` branch and ledger `packageFolders` predicate stayed. The five filesystem policies have comparison evidence in this file and the tooling inventory. The rejected Defaults glob differed on paths containing newlines.

## Advisory review

The integration pass called the configured Traits server from this worktree with explicit changed filenames and all eleven rules. The original audit had 175 eligible TypeScript files. The integration pass included the additional Codex reader and assessed the final contents of all 176. Scratchpad is outside the configured review scope. This pass supplied the automated review missing from two of the delegated reports.

The collection advice led to another pass over keyed draft records. The remaining positive filter classifications concerned the indexed public mapping helper, ordered raw Git record decoding, multi-target documentation links, link extraction that records consumed positions, and Fallow's literal ignored-folder prefixes. The first four have the dispositions in the scope reports. Fallow interprets the folder prefix it extracts from a restricted config pattern literally, including metacharacters. Compiling that prefix as a glob would widen its meaning. The inconclusive excerpts did not establish further behavior-preserving changes. The remaining advice concerns existing schema ownership, optional fields, defaults and union definitions outside the filter migrations.

## Integration with current main

Main advanced to `a01d2375c` during verification. A follow-up reviewed the 22 changed or added TypeScript files between the bases and reran the census across the integrated tree. This base contains 3,084 tracked JavaScript and TypeScript files. The new Codex reader decodes thread IDs with a Result directly in `A.filterMap`; omitted IDs still contribute to its original unjudged count. The receipt reader keeps the upstream evidence adapter for each harness. The earlier T3Witness exception now resides in the shared WitnessPages reader, whose callback records unread pages. True multi-entry expansion and the Codex checks for real filesystem roots and the required thread-specific basename stayed. All 29 agent-record tests passed after integration.

The publication integration uses `d2e7466f6` as its branch base. The base has 3,096 tracked source files. The second integration preserved the incoming Formatter imports and migrated the new sign-out progress reader, which skips organizations without a member ID while preserving organization order. The final census on that base went from 200 to 10 direct array map-and-compact calls, 95 to 330 array filter-maps, 5 to 248 Option adapters, zero to 16 ordered filter cases and zero to five path policies. The final Traits pass covered the 177 eligible changed TypeScript files.

## Verification

The changed-file gate on the first integrated base passed all 579 tasks, including 69 cache replays. The dedicated edit-hook suite passed all 11 tests, the draft suite passed all 286 tests, and the second witness integration passed all 29 agent-record tests. On the publication base, 578 of 580 changed-file tasks passed. Six agent-record tests and one CLI release test exceeded the 30-second limit. The fresh publication clone used Node 22.23.4 and Bun 1.4.4 and passed the documentation and root-law stages. Local publication checks were stopped at the workstation owner’s request and the remaining verification moved to hosted CI. The local run has a partial receipt. The pull request records the tested head, base and tree.

## Hosted review follow-up

Fallow reported four duplication locations and three complexity warnings on the first published patch. The item write and take-back sagas now share the projection receipt reader. The identity checker and fixer share declaration-name extraction, while each still controls its own rules for default exports and type-only specifiers. The identity checker uses a predicate for its annotation-step selection. The edit hook now reads bindings, guarded returns, directory prefixes and index-sensitive callbacks in separate functions. Census counts above describe the audited patch before these review edits.

Preview stopped before deployment because the shared Cloudflare state store was already at v10 and this branch's Alchemy pin supports v9. The dependency update in [PR 1046](https://github.com/beep-effect/inventory-import/pull/1046) logged the upgrade from v9 to v10. The [Preview refusal](https://github.com/beep-effect/inventory-import/actions/runs/47293125017/job/144906077736) protected the newer store. The security scan reported zero candidates on changed lines.
