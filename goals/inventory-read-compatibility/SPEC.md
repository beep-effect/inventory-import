---
type: Goal
title: "inventory-read-compatibility"
description: Protect the Items browser query and MCP list_items through deployment skew with supported callers and a required CI comparison.
status: active
from: explorations/versioning
---

# Inventory read compatibility

## Objective

Protect [CatalogMemberApi.ItemsPage](../../packages/catalog/domain/src/Item/ItemsPage.query.ts) and
[POST /mcp](../../packages/access/host/src/McpItems.http.ts) across independent caller and server deployments.
[Benjamin's target decision](../../explorations/versioning/decisions/2026-12-15-protect-catalog-member-items-page.md)
follows the browser after Move 4.

## Non-goals

- Neither retired HTTP route (`GET /api/v1/items` and `GET /api/v1/items/page`) returns.
- Other model queries, Witness, CLI output revisions and durable reader matrices remain separate work.
- No silent retirement or coordinated upgrades.

## Constraints

Keep the release separate from each contract revision and MCP protocol negotiation. Protect exact decimal digits,
nulls, session and storage refusals, consistency receipts, grant revocation and tenant boundaries. Load approved
baselines independently of candidate edits and exercise additions too.

## Acceptance

- [ ] The support register pins the oldest supported and previous deployed revisions of both reads, release, generators, old decoders and synthetic credential-free requests, replies, refusals and isolation examples.
- [ ] Exercise both caller directions, including rollback, empty search, sorted and filtered pages, empty results, omitted and supplied receipts, typed model refusals, MCP discovery and calls, and HTTP 403 with JSON-RPC -32001 and the original id.
- [ ] Prove optional additions with tolerant and strict callers. Reject required receipts, wrapped or renamed pages, a renamed tool and raw arrays with surface, operation, direction, revision and fixture diagnostics.
- [ ] Required PR and merge-queue checks reject missing baselines, missing generators and same-PR snapshot tampering.

## Decisions

- [Follow the member query after Move 4](../../explorations/versioning/decisions/2026-12-15-protect-catalog-member-items-page.md)
- [Versions use release identity plus per-surface compatibility identities](../../explorations/versioning/decisions/2026-12-15-release-identity-plus-per-surface-compatibility-identities.md)
- [Judge breaking changes by caller direction and deployment skew](../../explorations/versioning/decisions/2026-12-15-breaking-changes-judged-by-caller-direction-and-deployment-skew.md)
- [Refuse breaking changes with a required CI comparison against explicit supported baselines](../../explorations/versioning/decisions/2026-12-15-required-ci-comparison-against-explicit-supported-baselines.md)
- [Update versioning HTTP target to GET /api/v1/items/page, graduate, and start after #1805](../../explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate.md)
