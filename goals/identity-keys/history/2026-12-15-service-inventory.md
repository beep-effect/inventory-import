---
type: History
title: Service declaration inventory
description: Independent syntax counts compared with the identity law before the request context migration.
---

# Service declaration inventory

At `afb8df849b`, the source and lockfile matched the baseline at `e8e4617d23`.
`bun run beep laws identity --census` reported zero in every column across 72 workspaces.
It counts violations, excluding both valid persisted literals in the old law. For independent totals I used
`ast-grep scan` for TypeScript and TSX member expressions ending in Service, Reference or RequestContext
under packages, apps and scratchpad. I checked imports, searched for computed access and destructuring
with `rg`, and grouped by census workspace, including the inventory CLI with its app.
The other 43 workspaces had no matching declarations.

The 172 declarations comprise 147 curried service classes, 17 direct reference constants, four HTTP and
two RPC middleware classes and two request context classes. Forward counts one additional call that
passes through the supplied key inside `Journal.Service`. Check the declaration at the factory caller.
The two raw request contexts are the entire stored-key migration. No ordinary declaration required a rename.

| Workspace | Service | Reference | HTTP | RPC | Request | Forward |
| --- | --- | --- | --- | --- | --- | --- |
| apps/inventory | 10 | 1 | 0 | 0 | 0 | 0 |
| apps/model | 2 | 4 | 0 | 0 | 0 | 0 |
| packages/access/contract | 0 | 0 | 1 | 0 | 0 | 0 |
| packages/access/domain | 10 | 0 | 0 | 0 | 0 | 0 |
| packages/access/host | 7 | 0 | 0 | 0 | 0 | 0 |
| packages/access/web | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/catalog/domain | 23 | 1 | 0 | 1 | 1 | 0 |
| packages/catalog/web | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/agent-record-ingest | 2 | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/better-auth | 1 | 2 | 0 | 0 | 0 | 0 |
| packages/drivers/d1 | 3 | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/openrouter | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/drivers/quickbooks-online | 6 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/agent-record-model | 6 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/github-reporting | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/jsonl | 0 | 1 | 0 | 0 | 0 | 1 |
| packages/foundation/modeling/npm-spec | 2 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/sbom | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/semver | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/modeling/workflow | 3 | 0 | 0 | 0 | 0 | 0 |
| packages/foundation/primitive/locale | 3 | 0 | 1 | 0 | 0 | 0 |
| packages/foundation/primitive/observability | 0 | 1 | 0 | 0 | 0 | 0 |
| packages/infra | 1 | 5 | 0 | 0 | 0 | 0 |
| packages/kernel | 4 | 0 | 2 | 0 | 0 | 0 |
| packages/ontology | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/tooling/tool/app-map | 11 | 0 | 0 | 0 | 0 | 0 |
| packages/tooling/tool/cli | 45 | 2 | 0 | 0 | 0 | 0 |
| packages/usage/contract | 1 | 0 | 0 | 0 | 0 | 0 |
| packages/usage/domain | 0 | 0 | 0 | 1 | 1 | 0 |

## Exclusions and gaps

- Vendored modeling utils owns two services and two references. Its vendor marker keeps them outside the law.
- Tests and fixtures contain 47 Context services, one reference, two HTTP and three RPC members,
  12 Journal services, one each on Stack, Collector and CloudflareEnvironment and five unrelated case
  selections. Keep fixtures outside source enforcement. The infrastructure test looks up Alchemy and
  Cloudflare providers by their supplied keys. Scratchpad has four experimental services.
- Twelve owned source selections named Reference are data constructors, cases and guards on unrelated
  receivers. Documentation, string fixtures and type references are absent from expression counts.
- The old reader missed curried constant initializers and aliases. The old writer shortened keys to the
  last segment. Test those forms independently of the current population, including ambiguous keys that
  must stay untouched. The package generator now exercises the persisted form as well as the flat form.

## Integration with main at `1337dfb977`

The pre-push check found two more forwards after the baseline inventory. In
`packages/foundation/capability/config-file/src/ConfigFile.schema.ts`, the returned service constructor
passes through its caller's `id`. The law checks declarations using the exported `ConfigFile.Service`.
In `packages/foundation/capability/mcp-kit/src/SanitizedSpan.ts`, `toolHandlerKey` passes `tool.id`
to both the Effect Tool handler lookup and registration. Changing it would disconnect those handlers.
Tests reject a literal in either adapter and the same parameter forwarding in an unrelated file.

## Acceptance results

[PR #1806](https://github.com/beep-effect/inventory-import/pull/1806) merged at `951d542948`.
The inventory above describes the opening baseline. Both stored keys survived the migration unchanged.

- The identity package passed its type check and 17 focused tests. The full run reported 24 passed and
  one skipped in that package. The tests pin literal output and reject invalid or widened names.
- Catalog passed 611 tests and usage passed 66. Both suites use historical key literals independent of the
  composer to restore synthetic command metadata, live attachments and scheduled payloads. No production
  data was used.
- The CLI identity suite passed 208 tests. Its temporary package feeds a raw request context key to
  `identityLaw(check)` and expects `Actor.ts:5 R5`. The repair tests check byte preservation, refusal of
  ambiguous rewrites and a clean second pass. The generator suite passed 58 tests.
- The local `bun run check` passed 603 tasks after migration, before the Fallow refactor. After integrating
  the new adapters, `bun run beep laws identity` reported zero files changed and `bun run beep docs check`
  passed for 3,255 documents.
- [Hosted CI on the final head](https://github.com/beep-effect/inventory-import/actions/runs/49518396807)
  passed on `51ef3d665c`, including the root laws, Fallow audit and similar-code review. The merge queue
  then tested integration with the newer main branch.
