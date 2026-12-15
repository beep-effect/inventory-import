---
type: Decision
title: "Update versioning HTTP target to GET /api/v1/items/page, graduate, and start after #1805"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Update brief to items.page + list_items, graduate, start after #1805 — Record the updated HTTP target (GET /api/v1/items/page) alongside POST /mcp list_items, update BRIEF.md, seed inventory-read-compatibility, and launch once #1805 merges."
  - "Update brief and launch immediately — Supersede to GET /api/v1/items/page + POST /mcp list_items, graduate now, and begin baseline/MCP work in parallel with #1805."
  - "Wait for #1805 before updating — Keep explorations/versioning in shape until Move 4 (#1805) lands, then refresh BRIEF.md against the settled Items contract."
  - "Protect POST /mcp list_items only for now — Narrow the first slice to MCP list_items and defer HTTP item reads until alchemy-domain-uptake finishes."
recommended: "Update brief to items.page + list_items, graduate, start after #1805 — Record the updated HTTP target (GET /api/v1/items/page) alongside POST /mcp list_items, update BRIEF.md, seed inventory-read-compatibility, and launch once #1805 merges."
answer: "Update brief to items.page + list_items, graduate, start after #1805 — Record the updated HTTP target (GET /api/v1/items/page) alongside POST /mcp list_items, update BRIEF.md, seed inventory-read-compatibility, and launch once #1805 merges."
supersedes:
  - "explorations/versioning/decisions/2026-12-15-first-baseline-protects-inventory-v1-and-list-items-mcp#HTTP items.list target replaced by GET /api/v1/items/page after PR #1788"
superseded_by:
  - "explorations/versioning/decisions/2026-12-15-protect-catalog-member-items-page#Replace the retired HTTP page target with the member model query"
---

# Update versioning HTTP target to GET /api/v1/items/page, graduate, and start after #1805

## Question

PR #1788 removed `GET /api/v1/items` (`items.list`) on `main` after [BRIEF.md](../BRIEF.md) was drafted, leaving `GET /api/v1/items/page` (`items.page`) + `POST /mcp` (`list_items`) while PR #1805 finishes Move 4 of `alchemy-domain-uptake`. How should [explorations/versioning](../README.md) proceed?

## Answer

Update brief to items.page + list_items, graduate, start after #1805 — Record the updated HTTP target (GET /api/v1/items/page) alongside POST /mcp list_items, update BRIEF.md, seed inventory-read-compatibility, and launch once #1805 merges. Benjamin chose; the agent recommended the same. This partially supersedes [the initial baseline choice](2026-12-15-first-baseline-protects-inventory-v1-and-list-items-mcp.md) on the HTTP item read target while keeping `POST /mcp` `list_items` unchanged, graduates [explorations/versioning](../README.md), seeds [inventory-read-compatibility](../../../goals/inventory-read-compatibility/SPEC.md), and holds its launch until PR #1805 lands.

## Rationale

`items.list` (`GET /api/v1/items`) was intentionally removed when the Items page moved to SQL-backed pagination in PR #1788. Pointing the HTTP compatibility baseline at `items.page` (`GET /api/v1/items/page`) keeps live HTTP coverage meaningful without resurrecting a deleted endpoint, and holding launch until PR #1805 merges avoids baseline churn while Move 4 settles the Items screens.

- **Rejected — Update brief and launch immediately:** Risks capturing baselines before Move 4 (#1805) finishes touching the Items read surface.
- **Rejected — Wait for #1805 before updating:** Leaves [BRIEF.md](../BRIEF.md) referencing a removed endpoint on `main` in the meantime.
- **Rejected — Protect POST /mcp list_items only for now:** Drops HTTP v1 contract coverage from the first proving pair.

## How to reverse

Record a new decision changing the pinned HTTP operation, adding `items.facets`, or starting [inventory-read-compatibility](../../../goals/inventory-read-compatibility/SPEC.md) before PR #1805 merges.
