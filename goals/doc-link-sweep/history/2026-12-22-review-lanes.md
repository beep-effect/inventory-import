---
type: History
title: Four review lanes for the remaining link repairs
description: Owner assignments, estimated first readings and CLI checkpoints after reserving table-schema.
---

# Four review lanes for the remaining link repairs

These estimates use the inventory at `e2a0188f7c`. The [grouping decision](../../../explorations/jsdoc-interconnections/decisions/2026-12-22-group-the-remaining-link-repairs.md) sets the publication order.
Recompute counts on the merged pilot and record any changes before assigning work.

## Before either reader starts

The [pilot](2026-12-22-table-schema-pilot.md#what-hosted-ci-caught) checked destinations and
collected verdicts before hosted CI evaluated the prose. A valid destination can still appear in
a second lead paragraph or displace the schema's own description.

1. Finish the owner's prose and links. Copy the schema annotation's description exactly into
   the single lead paragraph. Put navigation under **Details** and retain the required leading
   `@see` link. Follow [DOC-2](../../../docs/standards/documentation.md#doc-2-a-block-is-a-lead-three-optional-sections-examples-then-tags)
   and [DOC-11](../../../docs/standards/documentation.md#doc-11-a-schemas-or-a-blocks-lead-is-its-annotation).
2. At the candidate commit, rebuild the documentation model and findings for every affected
   owner on a worker. The workspace `doc-ledgers:check` task includes those dependencies.
   Running `bun run beep laws doc-ledgers` alone reads cached findings. Require fresh results
   covering the edited files and zero findings for both `doc-layout` and `doc-annotation-leads`.
   If the workspace build exceeds capacity, verify both findings files for each affected owner
   separately. A missing result never counts as zero. Record the revision and results before
   spending reader calls. Hosted CI still has to pass the full workspace check.
3. Give both readers that same source. If a correction changes the text, repeat the law check
   and obtain two fresh verdicts for every revised block. Keep earlier ballots for the audit.

## Publication order

Inventory SHA-256 `6ee9bc162d575442019936c1b9d2462143a438f501b09e1ceb8437ae4c446260`. 67 owners, 8,580 directions, approximately 8,722 edited blocks in 1,352 files and 2,846 first-pass calls. Each file costs two calls per batch of up to 24 changed blocks. Shared blocks count once. An uncovered export counts as one possible new block. Recompute from the real diff before reading.

Use 11 PRs across four lanes. Each nonempty cell is one PR. The number is the first-pass reader call estimate. Wait for the preceding wave to merge before starting the next. Within the same PR, commit shared definitions before their consumers, in phase order. Freeze each PR before publication and push once, then fix any CI findings. Keep every owner's evidence separate. The phase order comes from workspace dependencies, including dev and peer dependencies.

| Wave | Lane 1 | Lane 2 | Lane 3 | Lane 4 |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 586 | 50 | — | — |
| 2 | 122 | 244 | 542 | 502 |
| 3 | — | 418 | — | 30 |
| 4 | — | — | 56 | 176 |
| 5 | — | — | 120 | — |

Root means `.`. Use manual edits where the writer cannot select a package or prove a destination. Reread changed evidence after any correction. Escalate after three unresolved rounds.

## Lane 1 · 708 calls · 2614 directions

| Wave | Phase | Owner | Directions | Blocks | Calls | Prerequisites |
| ---: | ---: | --- | ---: | ---: | ---: | --- |
| 1 | 1 | `packages/foundation/modeling/identity` | 20 | 35 | 4 | — |
| 1 | 2 | `packages/foundation/modeling/schema` | 8 | 8 | 6 | packages/foundation/modeling/identity |
| 1 | 3 | `packages/drivers/commands` | 58 | 58 | 14 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/drivers/quickbooks-online` | 126 | 126 | 22 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/agent-record-model` | 252 | 252 | 50 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/csv` | 146 | 146 | 24 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/github-references` | 18 | 18 | 6 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/glob` | 36 | 36 | 26 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/jsonc` | 88 | 88 | 24 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/managed-section` | 46 | 46 | 16 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/markdown` | 180 | 180 | 40 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/semver` | 34 | 34 | 16 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/spdx` | 18 | 18 | 8 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/toml` | 82 | 82 | 22 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/vocabulary` | 156 | 156 | 18 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/xlsx` | 168 | 170 | 30 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/modeling/yaml` | 190 | 190 | 72 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/primitive/cli-help` | 14 | 14 | 2 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/primitive/observability` | 14 | 14 | 4 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/foundation/ui-system/ui` | 30 | 30 | 22 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 3 | `packages/patches` | 50 | 95 | 22 | packages/foundation/modeling/schema |
| 1 | 4 | `packages/drivers/d1` | 88 | 118 | 24 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/observability |
| 1 | 4 | `packages/drivers/openrouter` | 30 | 30 | 6 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/observability |
| 1 | 4 | `packages/foundation/capability/walker` | 28 | 28 | 6 | packages/foundation/modeling/glob, packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 1 | 4 | `packages/foundation/modeling/github-reporting` | 34 | 34 | 8 | packages/foundation/modeling/identity, packages/foundation/modeling/managed-section, packages/foundation/modeling/markdown, packages/foundation/modeling/schema |
| 1 | 4 | `packages/foundation/modeling/npm-spec` | 66 | 66 | 22 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/semver |
| 1 | 4 | `packages/foundation/modeling/text` | 70 | 70 | 24 | packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/schema |
| 1 | 4 | `packages/foundation/modeling/tsconfig` | 54 | 54 | 14 | packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/schema |
| 1 | 4 | `packages/foundation/ui-system/form` | 18 | 21 | 14 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/ui-system/ui |
| 1 | 4 | `packages/tooling/tool/agent-record` | 50 | 50 | 20 | packages/foundation/modeling/agent-record-model, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/cli-help, packages/foundation/primitive/observability |
| 2 | 5 | `packages/foundation/capability/config-file` | 40 | 40 | 18 | packages/foundation/capability/walker, packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/schema, packages/foundation/modeling/toml, packages/foundation/modeling/yaml |
| 2 | 5 | `packages/foundation/capability/file-processing` | 156 | 156 | 26 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 5 | `packages/foundation/modeling/jsonl` | 48 | 49 | 16 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 5 | `packages/foundation/modeling/package-json` | 78 | 78 | 22 | packages/foundation/modeling/identity, packages/foundation/modeling/npm-spec, packages/foundation/modeling/schema, packages/foundation/modeling/semver, packages/foundation/modeling/spdx |
| 2 | 6 | `packages/drivers/libpff` | 30 | 30 | 12 | packages/foundation/capability/file-processing, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 6 | `packages/foundation/capability/xdg` | 32 | 32 | 12 | packages/foundation/capability/config-file, packages/foundation/capability/walker, packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 2 | 6 | `packages/foundation/modeling/sbom` | 58 | 58 | 16 | packages/foundation/modeling/identity, packages/foundation/modeling/package-json, packages/foundation/modeling/schema, packages/foundation/modeling/spdx |

## Lane 2 · 712 calls · 2038 directions

| Wave | Phase | Owner | Directions | Blocks | Calls | Prerequisites |
| ---: | ---: | --- | ---: | ---: | ---: | --- |
| 1 | 1 | `.` | 136 | 153 | 50 | — |
| 3 | 3 | `packages/foundation/modeling/workflow` | 72 | 72 | 12 | packages/foundation/modeling/identity, packages/foundation/modeling/schema |
| 2 | 5 | `packages/foundation/capability/mcp-kit` | 74 | 74 | 24 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 5 | `packages/foundation/modeling/lockfiles` | 64 | 64 | 26 | packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/npm-spec, packages/foundation/modeling/schema, packages/foundation/modeling/semver, packages/foundation/modeling/yaml |
| 2 | 5 | `packages/foundation/modeling/rdf` | 208 | 208 | 36 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/spdx, packages/foundation/modeling/text |
| 3 | 5 | `packages/tooling/tool/app-map` | 258 | 258 | 58 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/cli-help |
| 2 | 6 | `packages/drivers/exiftool` | 54 | 54 | 12 | packages/drivers/commands, packages/foundation/modeling/identity, packages/foundation/modeling/rdf, packages/foundation/modeling/schema |
| 2 | 6 | `packages/foundation/capability/nlp-processing` | 228 | 228 | 48 | packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/rdf, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/observability |
| 2 | 6 | `packages/foundation/modeling/annotation` | 68 | 68 | 16 | packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/rdf, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 7 | `packages/drivers/wink` | 54 | 55 | 26 | packages/foundation/capability/nlp-processing, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/observability |
| 2 | 7 | `packages/foundation/capability/langextract` | 104 | 104 | 20 | packages/foundation/modeling/annotation, packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/rdf, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/observability |
| 2 | 7 | `packages/foundation/modeling/epistemics` | 92 | 92 | 36 | packages/foundation/modeling/annotation, packages/foundation/modeling/identity, packages/foundation/modeling/jsonc, packages/foundation/modeling/rdf, packages/foundation/modeling/schema, packages/foundation/modeling/semver, packages/foundation/modeling/text |
| 3 | 8 | `packages/catalog/domain` | 626 | 626 | 348 | packages/catalog/contract, packages/foundation/modeling/csv, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/modeling/xlsx, packages/foundation/primitive/locale, packages/foundation/primitive/observability, packages/kernel |

## Lane 3 · 718 calls · 1388 directions

| Wave | Phase | Owner | Directions | Blocks | Calls | Prerequisites |
| ---: | ---: | --- | ---: | ---: | ---: | --- |
| 5 | 5 | `packages/drivers/github` | 216 | 216 | 58 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/semver, packages/foundation/modeling/text |
| 2 | 5 | `packages/foundation/primitive/locale` | 42 | 42 | 14 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text |
| 2 | 6 | `packages/drivers/better-auth` | 54 | 54 | 10 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/locale, packages/foundation/primitive/observability |
| 2 | 6 | `packages/foundation/ui-system/data-table` | 118 | 124 | 74 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/locale, packages/foundation/ui-system/form, packages/foundation/ui-system/ui |
| 2 | 6 | `packages/kernel` | 64 | 64 | 26 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/vocabulary, packages/foundation/primitive/locale, packages/foundation/primitive/observability |
| 2 | 6 | `packages/review` | 198 | 198 | 154 | packages/foundation/modeling/csv, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/primitive/locale, packages/foundation/ui-system/ui |
| 2 | 7 | `packages/catalog/contract` | 334 | 334 | 220 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/xlsx, packages/foundation/primitive/locale, packages/kernel |
| 2 | 7 | `packages/client` | 42 | 42 | 30 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/locale, packages/kernel |
| 2 | 7 | `packages/usage/domain` | 30 | 32 | 14 | packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/kernel |
| 4 | 9 | `packages/catalog/host` | 48 | 48 | 18 | packages/catalog/contract, packages/catalog/domain, packages/drivers/d1, packages/drivers/openrouter, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/locale, packages/foundation/primitive/observability, packages/kernel |
| 4 | 10 | `apps/model` | 20 | 21 | 14 | packages/catalog/contract, packages/catalog/domain, packages/catalog/host, packages/drivers/better-auth, packages/drivers/d1, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/observability, packages/kernel, packages/usage/domain |
| 4 | 11 | `packages/infra` | 122 | 122 | 24 | apps/model, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/workflow |
| 5 | 12 | `apps/inventory` | 100 | 118 | 62 | apps/model, packages/catalog/contract, packages/catalog/domain, packages/catalog/host, packages/catalog/web, packages/client, packages/drivers/better-auth, packages/drivers/d1, packages/drivers/openrouter, packages/drivers/quickbooks-online, packages/foundation/modeling/csv, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/cli-help, packages/foundation/primitive/locale, packages/foundation/primitive/observability, packages/foundation/ui-system/ui, packages/infra, packages/kernel, packages/review, packages/usage/domain |

## Lane 4 · 708 calls · 2540 directions

| Wave | Phase | Owner | Directions | Blocks | Calls | Prerequisites |
| ---: | ---: | --- | ---: | ---: | ---: | --- |
| 2 | 5 | `packages/tooling/tool/cli` | 2100 | 2100 | 502 | packages/foundation/modeling/agent-record-model, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/cli-help, packages/foundation/primitive/observability |
| 4 | 8 | `packages/drivers/nlp-mcp` | 92 | 92 | 16 | packages/drivers/wink, packages/foundation/capability/file-processing, packages/foundation/capability/mcp-kit, packages/foundation/capability/nlp-processing, packages/foundation/modeling/identity, packages/foundation/modeling/jsonl, packages/foundation/modeling/schema, packages/foundation/modeling/text, packages/foundation/primitive/observability |
| 3 | 8 | `packages/ontology` | 134 | 135 | 30 | packages/catalog/contract, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/vocabulary, packages/foundation/primitive/cli-help, packages/kernel |
| 4 | 9 | `packages/catalog/web` | 214 | 214 | 160 | packages/catalog/contract, packages/catalog/domain, packages/client, packages/foundation/modeling/csv, packages/foundation/modeling/identity, packages/foundation/modeling/schema, packages/foundation/modeling/xlsx, packages/foundation/primitive/locale, packages/foundation/ui-system/data-table, packages/foundation/ui-system/form, packages/foundation/ui-system/ui, packages/kernel, packages/review |

## CLI checkpoints

Keep a single CLI branch and PR. Commit slices in this order, then run the changed-block review in the same checkout. The command saves each reader ballot immediately. Resume with the same flags and preserve the receipt directory. Complete one final pass after all edits. The ranges below use lexicographic file order within the CLI, with both endpoints included.

| Slice | First file | Last file | Directions | Calls |
| ---: | --- | --- | ---: | ---: |
| 1 | `packages/tooling/tool/cli/src/Cli.errors.ts` | `packages/tooling/tool/cli/src/commands/Check/CheckProfile.schema.ts` | 312 | 50 |
| 2 | `packages/tooling/tool/cli/src/commands/Check/CheckRecord.schema.ts` | `packages/tooling/tool/cli/src/commands/Ci/CensusPulls.schema.ts` | 302 | 48 |
| 3 | `packages/tooling/tool/cli/src/commands/Ci/CensusQuota.schema.ts` | `packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts` | 334 | 48 |
| 4 | `packages/tooling/tool/cli/src/commands/Deps/DepsLockfile.task.ts` | `packages/tooling/tool/cli/src/commands/Docs/Retype.task.ts` | 188 | 48 |
| 5 | `packages/tooling/tool/cli/src/commands/Docs/RuleChecks.schema.ts` | `packages/tooling/tool/cli/src/commands/Laws/AtomBuilds.check.ts` | 204 | 48 |
| 6 | `packages/tooling/tool/cli/src/commands/Laws/AtomNames.check.ts` | `packages/tooling/tool/cli/src/commands/Laws/KindGuides.schema.ts` | 78 | 48 |
| 7 | `packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts` | `packages/tooling/tool/cli/src/commands/Laws/TrackedIgnored.check.ts` | 70 | 48 |
| 8 | `packages/tooling/tool/cli/src/commands/Laws/Try.check.ts` | `packages/tooling/tool/cli/src/commands/Laws/internal/refCallbacksCode.ts` | 106 | 48 |
| 9 | `packages/tooling/tool/cli/src/commands/Laws/internal/scriptsCode.ts` | `packages/tooling/tool/cli/src/commands/Orchestrator/Successor.schema.ts` | 182 | 48 |
| 10 | `packages/tooling/tool/cli/src/commands/Orchestrator/Sweep.schema.ts` | `packages/tooling/tool/cli/src/commands/RootScripts/RootScripts.schema.ts` | 228 | 48 |
| 11 | `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdiomHints.schema.ts` | `packages/tooling/tool/cli/src/internal/time.ts` | 96 | 20 |
