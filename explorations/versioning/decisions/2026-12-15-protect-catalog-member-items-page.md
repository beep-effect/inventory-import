---
type: Decision
title: Protect CatalogMemberApi.ItemsPage alongside MCP
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - Protect CatalogMemberApi.ItemsPage
  - Restore a legacy HTTP adapter
  - Protect MCP only
recommended: Protect CatalogMemberApi.ItemsPage
answer: Protect CatalogMemberApi.ItemsPage
supersedes:
  - "explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate#Replace the retired HTTP page target with the member model query"
---

# Protect CatalogMemberApi.ItemsPage alongside MCP

## Question

After [Move 4](../../../goals/alchemy-domain-uptake/history/2026-12-15-move-4-items-screens.md) removed the HTTP page read, which caller should the compatibility goal protect alongside MCP?

## Answer

Benjamin chose “Protect CatalogMemberApi.ItemsPage” and the agent recommended the same. Follow the live Items caller and revise the HTTP-specific checks for the model contract.

## Rationale

The browser sends an ItemQuery with a required search string (empty for no search) and optional consistency receipts.
It reads an ItemPage and typed refusals. Protect those exchanges across browser and server skew. Both HTTP reads
stay retired. A legacy adapter would reintroduce a second read path. MCP alone would leave the browser uncovered.

## How to reverse

Record a new decision naming a replacement contract and how callers still using the query will be supported.
