---
type: Plan
title: "doc-migration, plan"
description: The sweeps of the doc-migration goal and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/documentation/BRIEF.md) holds the sketch and its rabbit holes.
Status is `todo`, `doing`, `done` or `dropped`. The table tracks verification on landed main.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The fixers over every package: refused tags out, categories generated, twins folded, annotation leads written | `doc-standard` | done [tag sentences](history/2026-12-10-tag-sentences.md) |
| 2 | Provenance and paths rewritten; decisions given their pointer and `governs` | 1 | done [multi-hit rows](history/2026-12-10-multi-hit-ledgers.md) |
| 3 | `@example` tags rewritten as run fences or deleted | 1 | done [the last four fences](history/2026-12-10-example-fences.md) |
| 4 | Overload blocks written on every dual | 1 | done [zero on main](history/2026-12-10-overload-blocks.md) |
| 5 | The loop's pass, package by package: written categories and comments | `doc-loop`, 1 | done [package review on #1087](history/2026-12-04-verified-package-review.md) |
| 6 | The ledgers removed | 2, 3, 4, 5 | done |

## Package migration receipts

The table records which integration pull requests changed source in each package. Package closure also requires the live documentation laws and example suite to pass.

| Pull requests | Packages |
| --- | --- |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087) | `@beep/agent-record`, `@beep/agent-record-ingest`, `@beep/agent-record-model`, `@beep/better-auth`, `@beep/browser`, `@beep/cli-help`, `@beep/csv`, `@beep/d1`, `@beep/doc-model`, `@beep/duckdb`, `@beep/infra`, `@beep/locale`, `@beep/observability`, `@beep/openrouter`, `@beep/schema`, `@beep/test-throw`, `@beep/unsafe-assert`, `@beep/utils`, `@beep/vocabulary`, `@beep/xlsx`, `@inventory/access-contract`, `@inventory/access-domain`, `@inventory/access-host`, `@inventory/access-web`, `@inventory/catalog-contract`, `@inventory/docs`, `@inventory/form`, `@inventory/kernel`, `@inventory/model-app`, `@inventory/taxonomy`, `@inventory/usage-contract`, `@inventory/usage-domain` |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087), [#1297](https://github.com/beep-effect/inventory-import/pull/1297) | `@beep/repo-cli`, `@inventory/app`, `@inventory/catalog-host`, `@inventory/catalog-web`, `@inventory/client`, `@inventory/ontology`, `@inventory/review` |
| [#958](https://github.com/beep-effect/inventory-import/pull/958), [#1018](https://github.com/beep-effect/inventory-import/pull/1018) | `@beep/identity`: at zero when the laws landed, and its last source change passed them |
| [#1033](https://github.com/beep-effect/inventory-import/pull/1033), [#1058](https://github.com/beep-effect/inventory-import/pull/1058) | `@inventory/agent-briefings-host`: written to the standard when it was added |
| [#1216](https://github.com/beep-effect/inventory-import/pull/1216) | `@beep/app-map`, `@beep/redaction`: written to the standard when they were added |
| [#1287](https://github.com/beep-effect/inventory-import/pull/1287) | `@beep/system-chrome`: written to the standard when it was added |
| None: vendored | `@beep/types`: copied from beep-effect and checked by `bun run beep vendor check`, which the goal's non-goals leave out |
| [#1016](https://github.com/beep-effect/inventory-import/pull/1016), [#1087](https://github.com/beep-effect/inventory-import/pull/1087) | `@inventory/catalog-domain` |
| [#1087](https://github.com/beep-effect/inventory-import/pull/1087), [#1167](https://github.com/beep-effect/inventory-import/pull/1167) | `@inventory/ui` |
| [#1638](https://github.com/beep-effect/inventory-import/pull/1638) | `@beep/infra`, `@inventory/access-domain`, `@inventory/model-app`: the last category-fixer twin blocks |
| [#1809](https://github.com/beep-effect/inventory-import/pull/1809) | `@beep/redaction` |
| [#1811](https://github.com/beep-effect/inventory-import/pull/1811) | `@beep/system-chrome` |
| [#1812](https://github.com/beep-effect/inventory-import/pull/1812) | `@beep/import-graph`, `@beep/memory-file-system` |
| [#1813](https://github.com/beep-effect/inventory-import/pull/1813) | `@beep/github-commands`, `@beep/github-references`, `@beep/github-reporting` |
| [#1815](https://github.com/beep-effect/inventory-import/pull/1815) | `@beep/semantic-web`, `@beep/walker`, `@beep/xdg` |
| [#1817](https://github.com/beep-effect/inventory-import/pull/1817) | `@beep/iri`, `@beep/managed-section`, `@beep/spdx` |
| [#1819](https://github.com/beep-effect/inventory-import/pull/1819) | `@beep/annotation`, `@beep/sbom`, `@beep/tsconfig` |
| [#1820](https://github.com/beep-effect/inventory-import/pull/1820) | `@beep/jsonl`, `@beep/semver`, `@beep/workflow` |
| [#1823](https://github.com/beep-effect/inventory-import/pull/1823) | `@beep/npm-spec`, `@beep/package-json`, `@beep/toml` |
| [#1824](https://github.com/beep-effect/inventory-import/pull/1824) | `@beep/text` |
| [#1826](https://github.com/beep-effect/inventory-import/pull/1826) | `@beep/glob` |
| [#1832](https://github.com/beep-effect/inventory-import/pull/1832) | `@beep/jsonc`, `@beep/lockfiles` |
| [#1833](https://github.com/beep-effect/inventory-import/pull/1833) | `@beep/config-file`, `@beep/mcp-kit` |
| [#1837](https://github.com/beep-effect/inventory-import/pull/1837) | `@beep/langextract` |
| [#1838](https://github.com/beep-effect/inventory-import/pull/1838) | `@beep/quickbooks-online` |
| [#1839](https://github.com/beep-effect/inventory-import/pull/1839) | `@beep/file-processing` |
| [#1840](https://github.com/beep-effect/inventory-import/pull/1840) | `@beep/epistemics` |
| [#1841](https://github.com/beep-effect/inventory-import/pull/1841) | `@inventory/client` |
| [#1856](https://github.com/beep-effect/inventory-import/pull/1856) | `@beep/rdf` |
| [#1857](https://github.com/beep-effect/inventory-import/pull/1857) | `@beep/table-schema` |
| [#1858](https://github.com/beep-effect/inventory-import/pull/1858) | `@beep/yaml` |
| [#1859](https://github.com/beep-effect/inventory-import/pull/1859) | `@beep/markdown` |
| [#1860](https://github.com/beep-effect/inventory-import/pull/1860) | `@beep/nlp-processing` |
| [#1867](https://github.com/beep-effect/inventory-import/pull/1867) | `@beep/app-map` |
| [#1871](https://github.com/beep-effect/inventory-import/pull/1871) | `@inventory/review` |
| [#1872](https://github.com/beep-effect/inventory-import/pull/1872) | `@inventory/data-table` |
| [#1874](https://github.com/beep-effect/inventory-import/pull/1874) | `@beep/infra` |
| [#1875](https://github.com/beep-effect/inventory-import/pull/1875) | `@inventory/catalog-web` |
| [#1883](https://github.com/beep-effect/inventory-import/pull/1883) | `@inventory/ui` |
| [#1885](https://github.com/beep-effect/inventory-import/pull/1885) | `@inventory/catalog-host` |
| [#1886](https://github.com/beep-effect/inventory-import/pull/1886) | `@beep/google-workspace` |
| [#1888](https://github.com/beep-effect/inventory-import/pull/1888) | `@inventory/catalog-domain` |
| [#1894](https://github.com/beep-effect/inventory-import/pull/1894) | `@inventory/app` |
| [#1895](https://github.com/beep-effect/inventory-import/pull/1895) | `@inventory/catalog-contract` |
| [#1900](https://github.com/beep-effect/inventory-import/pull/1900) | `@beep/kit-description` |
| [#1902](https://github.com/beep-effect/inventory-import/pull/1902) | `@beep/layer-tests`, `@beep/schema-tests`, `@beep/span-tests` |
| [#1903](https://github.com/beep-effect/inventory-import/pull/1903) | `@beep/commands`, `@beep/exiftool`, `@beep/libpff`, `@beep/n3`, `@beep/nlp-mcp` |
| [#1904](https://github.com/beep-effect/inventory-import/pull/1904) | `@beep/wink` |
| [#1905](https://github.com/beep-effect/inventory-import/pull/1905) | `@beep/github` |
| [#1938](https://github.com/beep-effect/inventory-import/pull/1938) | `@inventory/knowledge-contract`, `@inventory/knowledge-domain`: added compliant with the documentation standard |
| [#1939](https://github.com/beep-effect/inventory-import/pull/1939) | `@beep/anthropic`, `@beep/doc-text`, `@beep/firecrawl`, `@beep/git`, `@beep/openai`, `@beep/oxigraph`, `@beep/rdf-canonize`, `@beep/shacl`, `@beep/tika`: added compliant with the documentation standard |
| [#1992](https://github.com/beep-effect/inventory-import/pull/1992) | `@beep/github-actions`: added compliant with the documentation standard |
| [#1950](https://github.com/beep-effect/inventory-import/pull/1950), [#1988](https://github.com/beep-effect/inventory-import/pull/1988), [#2000](https://github.com/beep-effect/inventory-import/pull/2000), [#2014](https://github.com/beep-effect/inventory-import/pull/2014) | `@beep/repo-cli`: Step 5 documentation review batches A–D |
| [#2020](https://github.com/beep-effect/inventory-import/pull/2020) | Step 6: removed empty `provenance` and `comment-paths` ledgers across root and `@beep/repo-cli` |
| None: patches-only | `@inventory/patches`: holds patch files and tests with no library TypeScript source |

## Blockers

None.
