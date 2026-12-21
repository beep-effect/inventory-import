---
type: History
title: "The table assistant reads items"
description: "Move 9, ops-06 and the read-only case of web-42."
---

# The table assistant reads items

The site checks availability and takes [one allowance per request](../../../explorations/alchemy-domain/decisions/2026-12-17-an-assistant-request-takes-one-call-however-many-tool-steps.md).
The model Worker offers only ItemFacets and ItemsPage through the member API. Its middleware authenticates each
read and applies the [viewer cap](../../../explorations/alchemy-domain/decisions/2026-12-17-the-assistants-tools-read-at-the-agents-viewer-cap.md).
Two rounds allow a lookup and a follow-up. The last generation has no tools. The site still checks the whole
answer against the supplied columns and writes the assistant's activity line.

[The read-only decision](../../../explorations/alchemy-domain/decisions/2026-12-14-moves-8-to-10-brief-recommendations-adopted.md)
selects the first option of web-42. Only proposals would need a command id, so the browser request, stored
conversation and Undo stay unchanged. The MCP transport remains separate work for ops-07.

## Combined checks on December 21

After merging `1bbbcffe89` into the assistant branch, the MCP server and the assistant use the same
list of two queries. Each keeps its own session middleware. Both applications passed their type-checks.
The model Worker passed all 169 fast tests. ModelRoute and McpCompatibility passed 26 tests, and the
database-backed Assistant and TrialMcp suites passed 11. These checks used no paid provider.

On main at `1bbbcffe89`, `bun run --cwd packages/catalog/domain verify` passed in 336.93 seconds with
the committed Catalog.lock.json unchanged. The package moved from model to domain in `f9b945f64f`.

## The two transports on main at fd11af8f56

On December 21 I removed `ItemFacets` from the [shared list](../../../apps/model/src/CatalogMcp.layer.ts)
in a local checkout. Both [AssistantTools](../../../apps/model/test/AssistantTools.test.ts)
and [CatalogMcp](../../../apps/model/test/CatalogMcp.test.ts) failed their exact tool checks.
After I restored the file, the source diff was empty and all three tests passed.

For ops-07 the memory host listed only `ItemsPage` and `ItemFacets`. Prairie saw
one item and Harbor saw none, both in the page and in the facet count. The unsigned
page call returned `NotSignedIn`. The site uses the [OAuth bearer](../../../explorations/alchemy-domain/decisions/2026-12-17-outside-callers-use-the-mcp-oauth-bearer.md).
The 26 ModelRoute and McpCompatibility tests and 11 database-backed Assistant and
TrialMcp tests passed, including refusal after consent was revoked. The allowance
test got 40 model answers from 42 model steps before the rules answered request 41.

For web-42 the [browser](../../../packages/catalog/web/src/Assistant/TableAssistant.component.tsx)
takes the entry ID from the clock at the press and keeps it locally. The request sends
the prompt, table, columns and search capability. A repeated prompt is a new request.
The read-only choice gives the assistant no proposal command to deduplicate.
All 37 catalog web assistant tests passed, including version 2 storage, Undo and
rejection of a late answer after an organization switch.
