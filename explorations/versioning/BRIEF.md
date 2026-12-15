---
type: Brief
title: Protect the two Inventory item reads across releases
description: Compatibility comparison of Inventory v1 items.page and MCP list_items against supported callers, including refusals and deployment skew.
---

# Protect the two Inventory item reads across releases

## Problem

A browser expects a paginated `ItemPage` envelope from the items page route. An MCP client expects JSON text inside a content block.
Both can break when query parameters, envelope fields, or stored item fields change, even if the server builds and the app version advances.
The [surface inventory](research/01-surface-inventory.md) identifies the independent callers.

## Appetite

One HTTP operation and one MCP tool, including discovery and refusals. Benjamin's four December 15 answers
in PR #1791 settle identity, direction, enforcement and the first pair of reads. Following PR #1788 (which removed
`GET /api/v1/items` on `main`), [his update decision](decisions/2026-12-15-update-http-target-to-items-page-and-graduate.md)
replaced the HTTP target with `GET /api/v1/items/page` (`items.page`), confirmed this brief, graduated the packet, and
queued launch of `inventory-read-compatibility` until PR #1805 merges. Live captures and the supported deployment revisions
remain to be verified in the goal.

## Sketch

Track the shipped app and Inventory CLI build together. Give each machine contract a separate compatibility
identity. Keep the HTTP major addressable and track the MCP server and tool revision separately from the
negotiated protocol. Co-built internal types can follow repository revision until independently deployed or stored.

| Operation | Candidate request and success fixture | Refusal or breaking probe |
| --- | --- | --- |
| [items.page](../../packages/catalog/contract/src/Catalog.contract.ts) at [GET /api/v1/items/page](../../apps/inventory/test/server/ApiSurface.test.ts) | Send the supported caller [ItemQueryParams](../../packages/catalog/contract/src/Catalog.contract.ts) query (with optional `search` omitted as well as supplied) and decode [ItemPage](../../packages/catalog/contract/src/Item/ItemQuery.payload.ts) (`data` of [StoredItem](../../packages/catalog/contract/src/Item/values/StoredItem.value.ts), `pageCount`, `total`), including empty-result and sorted/filtered cases. | Exercise [Identity](../../packages/kernel/src/Identity.middleware.ts) without a session (401 NotSignedIn) and with unavailable storage (503). Making previously optional `search` required, narrowing `page`/`perPage`, or wrapping/renaming `ItemPage` fields breaks the old client. |
| [POST /mcp](../../packages/access/host/src/McpItems.http.ts) | Preserve JSON-RPC 2.0 ids. Check initialize (2025-06-18 and tools capability), tools/list (list_items with empty object properties), then tools/call with only the tool name. Decode the text in result.content as JSON and compare item values. | Revoke consent or remove membership with a still-readable grant. Expect HTTP 403 and RPC error -32001 with the request id. Renaming the tool or replacing text with a raw array must fail. |

Use the [confirmed sample](../../apps/inventory/test/server/Imports.slow.test.ts) and [MCP trial](../../apps/inventory/test/server/TrialMcp.slow.test.ts)
as starting points. Capture equivalent reads for a member and a grant in the same organization, with a distinct
item in another organization. Require that the foreign item never appears. Keep synthetic data and strip credentials.

1. Identify the oldest supported and immediately previous deployed contracts for each operation. Record release,
   revision, caller decoder, generated inventory and request, reply and refusal fixtures for each. If the revisions
   coincide, record both reasons for retaining that baseline. A checkout alone cannot establish support dates.
2. Send every supported old input to the candidate. Feed candidate successes and errors to the actual old
   decoders and compare interpreted values, including cost digits and nulls. Replay the reverse pairing wherever
   rollback leaves a newer caller talking to an older server. Preserve historical record reads across storage changes.
3. Demonstrate an optional reply field passing only for a caller known to tolerate it. Pair that control with
   a strict decoder that refuses the field and the breaking probes above. Representative fixtures supplement
   a directional contract comparison. Passing a few requests cannot establish acceptance of every old input.
4. Require the comparison in PR and merge-queue CI. Load the approved baseline set independently of candidate
   edits and also exercise additions. Fail on missing baselines or generators. Report surface, operation, direction,
   baseline revision and failing fixture. Prove that refreshing snapshots in the same change cannot hide a break.

## Rabbit holes

OpenAPI alone misses the separately mounted MCP route. Successful transport alone misses a change to the
JSON inside the text block. A new protocol date alone says nothing about which old tool calls still work.

## No-gos

No silent baseline retirement or coordinated upgrade requirement. An intentional break needs a separately
addressable contract or an adapter proved with old callers. Retiring support requires a recorded decision.

## Map

Confirmed goal `inventory-read-compatibility` (launches once PR `#1805` merges). First take both reads from their linked handlers through one
old caller's success and refusal, then exercise every supported baseline before requiring the check.

- NET-NEW work includes the support register, pinned caller fixtures, inventory generators, directional comparison
  and required CI integration. Reuse the route and trial tests above to verify the captures.
- Later, once this pair detects breaks and permits compatible changes, apply the direction rules to Witness
  and Model RPC. CLI output revisions and durable reader matrices remain separate follow-up work.
