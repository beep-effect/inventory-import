---
type: Goal
title: "inventory-read-compatibility"
description: Protect GET /api/v1/items/page (items.page) and POST /mcp (list_items) with explicit supported baselines, directional caller/server checks, and a required CI compatibility gate.
status: active
from: explorations/versioning
---

# `inventory-read-compatibility`

Graduated on 2026-12-15 from the [versioning brief](../../explorations/versioning/BRIEF.md). Read [report 01](../../explorations/versioning/research/01-surface-inventory.md) and [the HTTP target update](../../explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate.md) for the baseline surface and compatibility contract.

## Objective

Pin explicit supported baselines for the two independent item read contracts—[items.page](../../packages/catalog/contract/src/Catalog.contract.ts) (`GET /api/v1/items/page`) and [POST /mcp](../../packages/access/host/src/McpItems.http.ts) (`list_items`)—with their oldest supported and immediately previous deployed revisions, real old caller decoders, synthetic credential-stripped fixtures, and a required CI comparison that passes compatible additions for tolerant callers while refusing breaking changes in PR and merge-queue runs.

## Non-goals

- Protecting `GET /api/v1/items` (`items.list`), which was removed in PR #1788.
- Protecting `Witness` RPC, `Model` RPC, CLI output revisions, or durable reader matrices (deferred follow-up slices in the brief).
- Silent baseline retirement or requiring coordinated lockstep upgrades across callers and servers.

## Constraints

- Track compatibility identity per machine surface (`items.page` HTTP major/contract vs `list_items` MCP server/tool revision separate from negotiated MCP protocol `2025-06-18`).
- Check caller-server compatibility directionally (`old caller -> candidate server`, plus reverse `newer caller -> older server` rollback pairing where deployment skew permits), preserving exact cost digits, nulls, tenant isolation, and refusal codes (`401`/`503` on HTTP; `403` and JSON-RPC `-32001` with preserved request id on MCP).
- Load approved baselines independently of candidate PR edits so snapshot rewrites inside the same PR cannot mask a breaking change.
- Hold implementation launch until PR #1805 (`alchemy-domain-uptake` Move 4 Items screens) merges to `main`.

## Acceptance

- [ ] A support register records the oldest supported and immediately previous deployed contracts (release, revision, caller decoder, inventory generator output, and request/reply/refusal synthetic credential-stripped fixtures) for `GET /api/v1/items/page` and `POST /mcp` (`list_items`), reusing [Imports.slow.test.ts](../../apps/inventory/test/server/Imports.slow.test.ts) and [TrialMcp.slow.test.ts](../../apps/inventory/test/server/TrialMcp.slow.test.ts).
- [ ] Directional compatibility tests feed every supported old input (including omitted optional `search` on `ItemQueryParams`, empty-result queries, and JSON-RPC `initialize` / `tools/list` / `tools/call`) into old decoders, verify reverse rollback pairings where applicable, and prove cross-tenant isolation.
- [ ] Controls demonstrate an optional reply field passing only for a tolerant decoder while a strict decoder and planted breaking probes (requiring `search`, wrapping/renaming `ItemPage`, renaming `list_items`, returning raw array instead of `result.content` text) fail with surface, operation, direction, baseline revision, and fixture diagnostics.
- [ ] Required PR and merge-queue CI checks fail on breaking changes, missing baselines, or missing generators, and cannot be bypassed by editing baseline snapshots in the candidate PR.

## Decisions

- [Versions use release identity plus per-surface compatibility identities](../../explorations/versioning/decisions/2026-12-15-release-identity-plus-per-surface-compatibility-identities.md)
- [Judge breaking changes by caller direction and deployment skew](../../explorations/versioning/decisions/2026-12-15-breaking-changes-judged-by-caller-direction-and-deployment-skew.md)
- [Refuse breaking changes with a required CI comparison against explicit supported baselines](../../explorations/versioning/decisions/2026-12-15-required-ci-comparison-against-explicit-supported-baselines.md)
- [Update versioning HTTP target to GET /api/v1/items/page, graduate, and start after #1805](../../explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate.md)
