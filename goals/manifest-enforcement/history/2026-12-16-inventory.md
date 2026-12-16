---
type: History
title: Workspace ownership before manifest repair
description: The 108 workspaces at 593efe7186, their owners and the metadata missing before the first batch.
---

# Workspace ownership before manifest repair

Revision `593efe7186` includes [the two consumer checks](../../package-manifests/history/2026-12-16-public-imports.md)
from #2038. I expanded the ten patterns in the root's `workspaces`, appended `/package.json` and deduplicated
paths. The 108 matches agree with the tracked paths after excluding the root and the separate scratchpad.
The [original census](../../../explorations/package-manifests/research/01-manifests.md) had 84 workspaces.

The 105 owned workspaces lack a repository object. The four applications also lack a license. All descriptions
identify the purpose of the package. No workspace declares a homepage, so there are no destinations to verify.
The three packages with upstream provenance retain their versions and metadata. The UI workspace owns its
manifest even though some components come from upstream. The app release command owns the inventory app version.
The initial `bun run beep config-sync --check` agreed in 1,652 places.

| Directory | Name | Family or exemption |
| --- | --- | --- |
| `apps/docs` | `@inventory/docs` | application |
| `apps/inventory` | `@inventory/app` | application |
| `apps/model` | `@inventory/model-app` | application |
| `apps/taxonomy` | `@inventory/taxonomy` | application |
| `packages/access/contract` | `@inventory/access-contract` | context |
| `packages/access/domain` | `@inventory/access-domain` | context |
| `packages/access/host` | `@inventory/access-host` | context |
| `packages/access/web` | `@inventory/access-web` | context |
| `packages/agent-briefings/host` | `@inventory/agent-briefings-host` | context |
| `packages/catalog/contract` | `@inventory/catalog-contract` | context |
| `packages/catalog/domain` | `@inventory/catalog-domain` | context |
| `packages/catalog/host` | `@inventory/catalog-host` | context |
| `packages/catalog/web` | `@inventory/catalog-web` | context |
| `packages/client` | `@inventory/client` | web-kit |
| `packages/drivers/agent-record-ingest` | `@beep/agent-record-ingest` | drivers |
| `packages/drivers/anthropic` | `@beep/anthropic` | drivers |
| `packages/drivers/better-auth` | `@beep/better-auth` | drivers |
| `packages/drivers/commands` | `@beep/commands` | drivers |
| `packages/drivers/d1` | `@beep/d1` | drivers |
| `packages/drivers/doc-text` | `@beep/doc-text` | drivers |
| `packages/drivers/duckdb` | `@beep/duckdb` | drivers |
| `packages/drivers/exiftool` | `@beep/exiftool` | drivers |
| `packages/drivers/firecrawl` | `@beep/firecrawl` | drivers |
| `packages/drivers/git` | `@beep/git` | drivers |
| `packages/drivers/github-actions` | `@beep/github-actions` | drivers |
| `packages/drivers/github` | `@beep/github` | drivers |
| `packages/drivers/google-workspace` | `@beep/google-workspace` | drivers |
| `packages/drivers/libpff` | `@beep/libpff` | drivers |
| `packages/drivers/n3` | `@beep/n3` | drivers |
| `packages/drivers/nlp-mcp` | `@beep/nlp-mcp` | drivers |
| `packages/drivers/openai` | `@beep/openai` | drivers |
| `packages/drivers/openrouter` | `@beep/openrouter` | drivers |
| `packages/drivers/oxigraph` | `@beep/oxigraph` | drivers |
| `packages/drivers/quickbooks-online` | `@beep/quickbooks-online` | drivers |
| `packages/drivers/rdf-canonize` | `@beep/rdf-canonize` | drivers |
| `packages/drivers/shacl` | `@beep/shacl` | drivers |
| `packages/drivers/tika` | `@beep/tika` | drivers |
| `packages/drivers/wink` | `@beep/wink` | drivers |
| `packages/foundation/browser/browser` | `@beep/browser` | foundation |
| `packages/foundation/capability/config-file` | `@beep/config-file` | foundation |
| `packages/foundation/capability/file-processing` | `@beep/file-processing` | foundation |
| `packages/foundation/capability/langextract` | `@beep/langextract` | foundation |
| `packages/foundation/capability/mcp-kit` | `@beep/mcp-kit` | foundation |
| `packages/foundation/capability/nlp-processing` | `@beep/nlp-processing` | foundation |
| `packages/foundation/capability/semantic-web` | `@beep/semantic-web` | foundation |
| `packages/foundation/capability/walker` | `@beep/walker` | foundation |
| `packages/foundation/capability/xdg` | `@beep/xdg` | foundation |
| `packages/foundation/modeling/agent-record-model` | `@beep/agent-record-model` | foundation |
| `packages/foundation/modeling/annotation` | `@beep/annotation` | foundation |
| `packages/foundation/modeling/csv` | `@beep/csv` | foundation |
| `packages/foundation/modeling/epistemics` | `@beep/epistemics` | foundation |
| `packages/foundation/modeling/github-commands` | `@beep/github-commands` | foundation |
| `packages/foundation/modeling/github-references` | `@beep/github-references` | foundation |
| `packages/foundation/modeling/github-reporting` | `@beep/github-reporting` | foundation |
| `packages/foundation/modeling/glob` | `@beep/glob` | foundation |
| `packages/foundation/modeling/identity` | `@beep/identity` | foundation |
| `packages/foundation/modeling/iri` | `@beep/iri` | foundation |
| `packages/foundation/modeling/jsonc` | `@beep/jsonc` | foundation |
| `packages/foundation/modeling/jsonl` | `@beep/jsonl` | foundation |
| `packages/foundation/modeling/kit-description` | `@beep/kit-description` | foundation |
| `packages/foundation/modeling/lockfiles` | `@beep/lockfiles` | foundation |
| `packages/foundation/modeling/managed-section` | `@beep/managed-section` | foundation |
| `packages/foundation/modeling/markdown` | `@beep/markdown` | foundation |
| `packages/foundation/modeling/npm-spec` | `@beep/npm-spec` | foundation |
| `packages/foundation/modeling/package-json` | `@beep/package-json` | foundation |
| `packages/foundation/modeling/rdf` | `@beep/rdf` | foundation |
| `packages/foundation/modeling/sbom` | `@beep/sbom` | foundation |
| `packages/foundation/modeling/schema` | `@beep/schema` | vendor |
| `packages/foundation/modeling/semver` | `@beep/semver` | foundation |
| `packages/foundation/modeling/spdx` | `@beep/spdx` | foundation |
| `packages/foundation/modeling/table-schema` | `@beep/table-schema` | foundation |
| `packages/foundation/modeling/text` | `@beep/text` | foundation |
| `packages/foundation/modeling/toml` | `@beep/toml` | foundation |
| `packages/foundation/modeling/tsconfig` | `@beep/tsconfig` | foundation |
| `packages/foundation/modeling/utils` | `@beep/utils` | vendor |
| `packages/foundation/modeling/vocabulary` | `@beep/vocabulary` | foundation |
| `packages/foundation/modeling/workflow` | `@beep/workflow` | foundation |
| `packages/foundation/modeling/xlsx` | `@beep/xlsx` | foundation |
| `packages/foundation/modeling/yaml` | `@beep/yaml` | foundation |
| `packages/foundation/primitive/cli-help` | `@beep/cli-help` | foundation |
| `packages/foundation/primitive/locale` | `@beep/locale` | foundation |
| `packages/foundation/primitive/observability` | `@beep/observability` | foundation |
| `packages/foundation/primitive/redaction` | `@beep/redaction` | foundation |
| `packages/foundation/primitive/system-chrome` | `@beep/system-chrome` | foundation |
| `packages/foundation/primitive/types` | `@beep/types` | vendor |
| `packages/foundation/testing/import-graph` | `@beep/import-graph` | foundation |
| `packages/foundation/testing/layer-tests` | `@beep/layer-tests` | foundation |
| `packages/foundation/testing/memory-file-system` | `@beep/memory-file-system` | foundation |
| `packages/foundation/testing/schema-tests` | `@beep/schema-tests` | foundation |
| `packages/foundation/testing/span-tests` | `@beep/span-tests` | foundation |
| `packages/foundation/testing/test-throw` | `@beep/test-throw` | foundation |
| `packages/foundation/typing/unsafe-assert` | `@beep/unsafe-assert` | foundation |
| `packages/foundation/ui-system/data-table` | `@inventory/data-table` | ui-system |
| `packages/foundation/ui-system/form` | `@inventory/form` | ui-system |
| `packages/foundation/ui-system/ui` | `@inventory/ui` | ui-system |
| `packages/infra` | `@beep/infra` | infra |
| `packages/kernel` | `@inventory/kernel` | kernel |
| `packages/knowledge/contract` | `@inventory/knowledge-contract` | context |
| `packages/knowledge/domain` | `@inventory/knowledge-domain` | context |
| `packages/ontology` | `@inventory/ontology` | ontology |
| `packages/patches` | `@inventory/patches` | tooling |
| `packages/review` | `@inventory/review` | ui-system |
| `packages/tooling/tool/agent-record` | `@beep/agent-record` | tooling |
| `packages/tooling/tool/app-map` | `@beep/app-map` | tooling |
| `packages/tooling/tool/cli` | `@beep/repo-cli` | tooling |
| `packages/tooling/tool/doc-model` | `@beep/doc-model` | tooling |
| `packages/usage/contract` | `@inventory/usage-contract` | context |
| `packages/usage/domain` | `@inventory/usage-domain` | context |
