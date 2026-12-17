---
type: History
title: "back-pressure: what the late checks can say before CI"
description: The inputs and first useful reply of each law outside the edit list, both Fallow jobs, and how to compare a shorter run with the whole one in CI.
---

# What can answer before CI

Start with the file readers the hook already calls. Keep both Fallow jobs in CI. A changed file can select
one end of a similar pair. It cannot supply the other end or show that every function had a vector.

This is a source reading at `95e4e65a7d`. [Step 0](2026-12-17-step-0-week.md) counted **2,324 failed
jobs** in the late set. A failure in setup counts too. The report has no failing law within a job and no
write time for any of those failures. All counts below come from its table. A job's share is the most
one could reach by fixing everything in that job early. The expected saving for any individual move is
**not known**. Do not add shares for moves in the same job.

[The ceiling](../SPEC.md) is 5 seconds elapsed and 1 GiB peak, each at the 95th percentile for one hook
digest. Step 0's mixed versions gave 5,664 ms and 791 MiB. Only 28 calls named a digest. The current
estimate supplied for this inventory is about 1.2 GiB at that percentile, already over budget. Its digest
and sample were not verified here. Treat memory as exhausted. Even a visitor sharing a parse can allocate
more. No new edit work should ship until the whole call fits both limits with that work included.

## Reading the inventory

The job key in each row gives the count for the **entire** job. Names follow
[the partition table](../../../packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts)
and [the workflow](../../../.github/workflows/fleet-ci.yml). The plan can combine partitions or run
small selections in the plan job. These are their usual homes, with the before week's labels.

| Key | CI job | Failed jobs |
| --- | --- | ---: |
| R | The root laws | 321 |
| H | The root laws, the configs and the schemas | 299 |
| L | The root laws, the three longest | 235 |
| S | The root laws, the scratchpad's tests | 20 |
| D | The documentation laws | 156 |
| F | Fallow audit | 174 |
| V | Fallow similar code review | 306 |
| P | The plan of this run | 28 |
| B | Build and test jobs together, across package selections | 664 |

[CheckLaws](../../../packages/tooling/tool/cli/src/commands/Check/CheckLaws.command.ts) collects
[CLI tasks](../../../packages/tooling/tool/cli/turbo.json) and the [root documentation task](../../../turbo.json).
It folds [LedgerLaw](../../../packages/tooling/tool/cli/src/commands/Check/LedgerLaws.schema.ts) into
`ledger-laws`. The workflow also repeats named bans in R against the last passing push when it has a
base. That comparison needs CI's base even when the visitor works at the edit. There is no separate count
for the repeat. Only `doc-ledgers` goes to D. The repository's `docs:check` is in R.

[The late list](../../../packages/tooling/tool/cli/src/commands/Check/LateChecks.data.ts) names steps,
not the laws inside them. [LateChecks](../../../packages/tooling/tool/cli/src/commands/Laws/LateChecks.check.ts)
checks that list against the workflow and the hook. Its shares are still empty. All six entries in
[ByFileLaw](../../../packages/tooling/tool/cli/src/commands/Check/LawsByFile.schema.ts) are already in
[EditStage](../../../packages/tooling/tool/cli/src/commands/Hook/EditStage.data.ts). The older count in
[the laws guide](../../../docs/laws.md) includes `comment-paths`, now free of a ledger. Below are the
remaining commands, including ones reached under a different hook name. Read each row with its proof
method below. The verdict concerns the earliest useful answer. CI keeps the full check.

- **A** means one eligible file can expose a violation. **A1** uses source or text, **A2** an existing
  hook reader, **A3** a file count with main's allowance. None promises that the tree passes.
- **B** means changed paths at commit or push. **B1** uses the staged files, **B2** adds their package
  or a fixed group of companion files, **B3** uses the diff and main's ledger.
- **C** keeps the full answer in CI for the reason in the row. Existing pre-push runs may already give
  that answer when they run a whole partition. C proposes no additional local run.

### Root tasks outside the edit list

The inputs come from [the law readers](../../../packages/tooling/tool/cli/src/commands/Laws/),
[their commands](../../../packages/tooling/tool/cli/src/commands/Laws/Laws.command.ts) and
[the exceptions to input globs](../../../packages/tooling/tool/cli/src/commands/Check/WholeTreeLaws.schema.ts).
Names omit `:check`. File readers still need the law's path, test, generated and vendor exclusions.

| Law or task | Job | Inputs and limit of the reply | Verdict |
| --- | --- | --- | --- |
| conflict-markers | R | Git-eligible text, marker lines in one file | A1 |
| keys | R | One eligible file's key patterns, report location only | A1 |
| private-paths | R | Text plus path exceptions and scratch folder names. Check both names of moves and new folders | B1 |
| tracked-ignored | R | Entire Git index against all ignore rules. An ignore edit can change untouched paths | C |
| comment-paths, hazards | R | One source's comments and their syntax positions | A1 |
| provenance | R | Comments against every goal name. Adding a goal can invalidate old comments | C |
| decision-pointers | R | All decision slugs, governing paths and declarations, checked in both directions | C |
| silenced | R | One file's lint and compiler suppression comments | A1 |
| switch | R | Source and examples, already read as a hint | A2 |
| try, throw | R | Statements, examples and suppression marks in one file | A1 |
| tags | R | Tag construction, comparisons and local name flow in eligible source | A1 |
| auth-table-writes | R | Access host source and exact per-path exceptions. Include deleted exceptions | B1 |
| process-exits | R | One source's termination calls and status writes | A1 |
| loggers, metrics, scopes, span-keys | R | File-local logging, metric, scope and span syntax against the readers' known names | A1 |
| service-shape, opaque-structs | R | Service and schema declarations already visited under shapes | A2 |
| dual | L | Function declarations, generators and class members under shapes | A2 |
| fn-return, schema-types | H | Generator annotations and schema types under shapes | A2 |
| logging-privacy | H | One file's expressions and bindings against the log key registry | A1 |
| literal-case | H | Schema calls, tags and adjacent exception comments in one owned file | A1 |
| imports | H | Source, examples or standing document, package exports and installed module paths | B2 |
| format, sort-imports, type-imports | R | Eligible files plus oxfmt and oxlint profiles. Reuse the staged repair pass | B1 |
| scripts | R | Runnable paths, manifests, workflow steps and CLI entry points. A removed command can strand callers | C |
| registry-order | R | Root and CLI manifest scripts and Turbo task keys in their written order | B2 |
| late-checks | R | Workflow, late list, hook source, edit and by-file lists together | B2 |
| workflow-fingerprints | R | Workflow files and the reviewed fingerprints, including missing or added files | B2 |
| law-inputs, ci-partitions | R | All task definitions, input exceptions, packages and partition coverage | C |
| fallow-projects | R | All compiling TS projects against the Fallow project list | C |
| screens | R | App dependencies, screen packages and both stylesheet discovery lists | C |
| boundaries, internals | R | Workspace manifests, exports and imports across consumers. A public change reaches unchanged files | C |
| cycles | R | Import graph, including the unchanged return path | C |
| identity | R | Package composers and declarations across their workspaces | C |
| manifests, version-sync, config-sync | R | Workspace manifests against shared versions, templates and generated configuration | C |
| lockfile | R | Workspace dependency set and Bun's resolved lock. Staged repair cannot certify the install | C |
| alchemy, vendor | R | Vendored sources, pins, package overrides and content inventories | C |
| patches, patches:prove | R | Installed patched packages and proof fixtures | C |
| ceilings | R | Sum of all screen packages’ stage C ceilings against the shared cap | C |
| docs | R | Document tree, packet structure, links and history. A removed target affects other pages | C |
| ontology-terms | R | Vocabulary and source marks across records | C |
| clones | R | Fallow duplicate groups over the tree, including unchanged peers | C |
| configs | H | Every TS project, base config, source and installed types | C |
| model-inputs | H | Model imports followed beyond the package against declared Turbo inputs | C |
| deprecated-apis (deprecated) | H | Resolved declarations in the project and installed libraries | C |
| record-counts, schema-operations | H | Type checker resolves APIs, aliases and schema owners through imports. Edit hints cover only part | C |
| promises | L | Syntax plus typed thenables across imports. CheckLaws records 182–192 seconds in earlier CI | C |
| discarded-nested-effect, misused-spread, typed-lint, utf8-byte-size | R | Project types for effects, spread values, lint rules and resolved signatures respectively | C |
| ref-callbacks (refs) | R | Screen bindings and the package exports that identify imported hooks | B2 |
| locale-format, plural-helpers, schema-messages, direction-classes | R | Formatting, plural, schema text and layout readers with package selection and per-package ledgers against main | B3 |
| scratch | S | Experiment folders including ignored files, imported workspaces and installed types | C |
| scratch-lint, scratch-tests | S | Experiment lint environment and executable test suite respectively | C |

### Ledger laws outside the edit list

Each row also reads main for the comparison. The container itself stays whole for every member without a
proved shorter mode. Its count belongs to L once.

| Law | Job | Inputs and limit of the reply | Verdict |
| --- | --- | --- | --- |
| ledger-laws | L | Union of member inputs and base ledgers. A single changed file cannot clear the batch | C |
| assertions | L | Lint overrides, cast counts, suppressions and unsafe exceptions across the tree | C |
| diagnostics | L | Directive text including strings and the file's allowance | A3 |
| or-die, unchecked, waits | L | File-local defect conversions, disabled checks or real clocks, with source and test eligibility | A3 |
| atom-builds, atom-names | L | UI package role, atom and runtime paths, exports and keyed declarations | B3 |
| block-files | L | Domain manifest layer, block kind and file suffix | B3 |
| component-names, event-props, props-types | L | UI package membership, file stem, declarations and props | B3 |
| fast-refresh | L | Screen and scratch file selection, lint profile, suppression scan and findings | B3 |
| module-folders, pattern-keys | L | All names in a touched package against manifest modules or export patterns and targets | B3 |
| words | L | UI layer, scratch membership and each file’s table and sentence declarations | B3 |

### Documentation, package checks and Fallow

| Check | Job | Inputs and limit of the reply | Verdict |
| --- | --- | --- | --- |
| doc-findings | D | Package's compiled documentation model, shared by the readers below | C |
| doc-annotation-leads, doc-blocks | D | Published descriptions and exported records including merged declarations | C |
| doc-categories, doc-layout, doc-tags | D | Extracted roles, sections, examples and tags. Raw comments lack the model's ownership and role | C |
| doc-links | D | Links and destination records across modules | C |
| doc-overloads | D | Shared description and all signatures and examples of a dual | C |
| doc-ledgers | D | Every package's generated findings. Despite the name no allowance remains | C |
| encoded | B | Package-specific encoded:write generates drift tests before type checking. Needs the package program | C |
| exports | B, all but the two longest (199) | UI kit check compares vendored components and hooks with the package manifest | B2 |
| Fallow audit | F | Installed tree, project graph, configuration and introduced issues against the tested merge's first parent | C |
| Enforce complexity limits on introduced test functions | F | Native audit artifact with function attribution and severity, including declarations off changed lines | C |
| Security candidates | F | Base-relative security output and PR context for the comment. No separate failure count | C |
| Similar functions, Similar functions across the repository | V | Changed functions against the corpus, or all slices, with model and vectors | C |
| Every candidate has a verdict | V | Discovery JSON, completion status and committed verdicts across the tree | C |

`format-hook` and `scripts-hook` are hook adapters with no separate CI job. The former formats one file,
the latter can already reject a script filename on Write. Neither settles the whole task. `places` and
`lower` inspect or maintain the shape sweep and have no independent CI verdict.

### Other steps on the late list

These rows account for the rest of the named steps without treating packages, journeys or proofs as laws.
Counts again come from step 0. A dash means no separate count in that table.

| Step or family | CI job and failed jobs | Inputs and verdict |
| --- | --- | --- |
| The commits this pull request adds | P | B1 for the branch range, CI still uses the actual PR parents and enforcement mode |
| The bans' ledgers against the last passing push | R | C, needs the passing push selected from hosted history |
| Package check, test and build | CLI and catalog domain 128, CLI second set 35, drivers 32, other workspaces 199, app and longest tests 114, modeling, heaviest modeling and docs site — | C, dependency closure, compilers, builds and suites |
| Catalog screen check, lint and tests | Check and test the catalog's screens 32 | C, package and tests |
| Other workspaces' slow tests and grid keys | Slow tests and the data grid 68 | C, live services and browser |
| App slow tests including the slow and live step | First half 30, second half 20 | C, test suites and fixtures |
| Two reviewers, API reference sends, account switching, username, browser handoff and repeat imports | Two reviewers on one draft 18 | C, running app, accounts, browser and persisted drafts |
| Static reference and graphs | Documentation site — | C, built site and browser |
| Kit and Result in Chromium, Website startup CPU | App and longest tests 114 | C, built app and browser. The CPU step allows failure |
| Affected or every domain | Domain verification — | C, selected domain programs and their dependencies |
| Proofs, review comparison, mutant sample and search | The model's proofs 22, model against review region —, sample 22, search 35 | C, executable models, proof and search runs |
| Gate 9 | The reasoner on the vocabulary — | C, ontology closure and reasoner jar |
| Stop a plan that loses the database | Preview 16 | C, generated infrastructure plan |

Step 0 groups six other checks into 14 failures. It gives no basis for assigning them to the dashes.

## What would have to change

[Publication](../../../docs/publication.md), [Lefthook](../../../lefthook.yml) and
[PrePushPlan](../../../packages/tooling/tool/cli/src/commands/Ci/PrePushPlan.task.ts) already provide
two places to answer. Pre-commit runs `beep lint fix --staged` and `beep deps lockfile --staged`
without blocking. Partial staging matters. Pre-push runs the selected documentation and root laws on
the prospective merge. Selecting a partition still lets a law read the whole tree. Step 0 recorded no
commit or push refusals. That does not establish that the hooks ran or passed on every change.

| Method | Reuse and work needed | What hosted CI should compare |
| --- | --- | --- |
| A1 | Use the [edit batch](../../../packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts), existing text readers or listed visitors. Expose the single-file reader where the command walks Git. Share the source and parse where compatible. Respect external registries and exclusions | Whole findings on the edited path versus the visitor, including examples, excluded files, exceptions and parser stops |
| A2 | Reuse [sweptSpecs](../../../packages/tooling/tool/cli/src/commands/Laws/Sweep.check.ts) under shapes. Attribute its findings without another scan. For switch reuse readSwitches from idiomHints and prove scope before turning advice into a refusal | Compare each underlying task with its attributed findings, including multiple mistakes in a batch, and compare switch source and example locations |
| A3 | Adapt each count reader to listedLawByFile and the hook's cached merge-base ledger. A new or higher count can speak now. Falling counts and removed lines wait for the diff | Compare the complete diff verdict both ways and separately compare only increases at edit. Try raising the allowance in the same change |
| B1 | Use index paths and staged bytes for outstanding findings, including deletes and both sides of moves. Leave partial files untouched. At push use commits check on the proposed range | Recreate staged snapshots, compare remaining violations after the same repairs, test a dirty working copy and compare commit decisions with CI's range on the same base |
| B2 | Route changed paths to the existing package or registry reader. Include the whole companion set, installed exports where needed and both packages on a move. Reuse the workflow drift guard already at push | Compare against all packages or registries, including a manifest-only change, an export removal and a workflow deletion |
| B3 | Reuse ledgerAgainst and changed paths. Add package selection to readers with their own loops, include old and new ledger shards and run the same lint profile for fast-refresh | Compare with all ledgers, including a renamed target, removed allowance, changed layer, vendor change and stale entry |

For **every** proposed shortcut, run the comparison in hosted CI on the same merge and base as the
whole check. Follow [the existing comparison](../../check-selection/history/2026-12-09-step-3c-laws-by-file.md)
over the latest 50 merges. `bun run beep check by-file` covers registered file ledger laws only.
Extend its comparison for new ledger readers. For other tasks add a hosted comparison using the same
selection and verdict rules. Require an actual short run on a green base and no differing verdicts there.
Keep differences on already-red bases separate. A whole fallback gives no evidence of a short run.
Include deliberately failing fixtures where history never exercises the rule. Compare refusal locations
and remedies as well as pass or fail. For an edit, compare the subset it can assert and also test the
complete changed set against the whole verdict before claiming equivalence.

If an input can invalidate untouched files, such as a shared config, CLI reader, dependency, ledger,
ignore rule or package list, keep the whole run. If the hook lacks its base, times out or cannot read the
input, stay silent. Report skipped calls separately. Keep CI authoritative. No proposed shortcut has
passed this comparison here.

## Can similar code name candidates for one file?

**It can request them. There is no evidence it can return a complete list within the ceiling.**
[SimilarCode.task.ts](../../../packages/tooling/tool/cli/src/commands/Ci/SimilarCode.task.ts) starts
the change scan with `fallow similar-code --changed-since HEAD^1` in CI. Its slice discovery accepts
`--file` and sets `--top 4096`. A file slice can include functions unchanged by the diff. The other
side can be anywhere in the tree. Every eligible function needs a vector. The workflow restores a
model and source-keyed vectors, so cache hits avoid embedding work. Missing vectors can require more
runs. The command allows four attempts and reports Fallow's 15-minute embedding limit. A comparison
limit splits a slice until a single file remains. Even that file can be partial.

The full scan starts with 48 files per slice according to the same command. Review joins the discoveries
with committed verdicts by candidate ID or review key. Unresolved pairs and missing vectors can fail
the job. Other partial phases can warn. A cached verdict alone cannot discover a new pair.

Before proposing an edit reply, compare a file slice with the changed-function pairs from the merge scan
and the corresponding full slices in CI. Check both directions, pair keys, unmatched verdicts, candidate
limits and completion flags. Include cold and warm caches, changed peers, deleted functions and a large
file. Measure end-to-end time and peak memory including model load and child processes, then the whole
hook's percentiles for one digest. A warm isolated lookup would establish neither limit.

## Order to try

This ranks reuse and possible reach. Percentages are rounded from the step 0 counts divided by 2,324.
The rows overlap. To estimate savings, first attribute each failed job to its failing steps and laws,
then count jobs whose failures the earlier reply would have exposed in full.

| Rank | Move | Job share within reach at most | Added elapsed time and peak memory |
| --- | --- | --- | --- |
| 1 | Compare switch advice with refusals and reuse its existing read | R, 321 (13.8%) | No second parse needed. Reporting cost and peak increase not known |
| 2 | Surface remaining imports errors on staged files after repair | H, 299 (12.9%) | No edit work. Extra staged reads and export lookup time and memory not known |
| 3 | Share the source for comment-paths, hazards and suppression marks | R, 321 (13.8%) | Extra visits and finding allocations. Time and memory not known |
| 4 | Try literal-case and logging-privacy on the existing parse | H, 299 (12.9%) | Additional binding and syntax work. Time and memory not known |
| 5 | Compare diagnostics, or-die, unchecked and waits against cached allowances | L, 235 (10.1%) | Additional counts and ledger shards. Time and memory not known |

Counting shapes under its individual names would improve attribution but would catch no new mistake by
itself. Fallow's 480 failures make it worth separating scan failures from missing verdicts in hosted
records. They do not justify loading a model into the hook.

## Evidence still missing

No local check, scan, census, timing or memory measurement was run for this inventory. No GitHub job
logs or artifacts were sampled. Individual law frequencies, overlap, skipped hooks, cache hit rates,
current per-digest costs, proposed agreement and actual savings are not verified. The before week
cannot show whether these moves meet the write-to-refusal target. No change to enforcement follows
from this inventory alone.
