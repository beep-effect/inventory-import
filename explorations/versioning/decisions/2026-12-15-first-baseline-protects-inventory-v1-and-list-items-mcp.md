---
type: Decision
title: "First baseline protects Inventory v1 items read and list_items MCP read"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Protect one live independent caller first (Inventory v1 items read + list_items MCP read)"
  - "Start with internal automation (Inventory help-tree and api document JSON)"
recommended: "Protect one live independent caller first (Inventory v1 items read + list_items MCP read)"
answer: "Protect one live independent caller first (Inventory v1 items read + list_items MCP read)"
superseded_by:
  - "explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate#HTTP items.list target replaced by GET /api/v1/items/page after PR #1788"
---

# First baseline protects Inventory v1 items read and list_items MCP read

## Question

To prove the CI breaking-change gate on real artifacts before expanding across all five surfaces in [report 01](../research/01-surface-inventory.md), which consumer should supply the first pinned baseline?

## Answer

Protect one live independent caller first (Inventory v1 items read + list_items MCP read). Benjamin chose; the agent recommended the same. The first comparison pins the oldest supported Inventory v1 items read contract and `list_items` MCP read beside the immediately previous deployed contract, verifying representative requests, replies, and refusals so compatible additions pass and breaking changes fail before extending the direction rules to Witness and Model RPC.

## Rationale

Both surfaces already have concrete contract sources and independent callers, letting the first gate prove live HTTP and MCP protection end to end rather than testing only internal documentation automation.

- **Rejected — Start with internal automation (Inventory help-tree and api document JSON):** Cheaper locally, but defers external caller protection on HTTP and MCP surfaces to a later slice.

## How to reverse

Record a new decision pinning internal CLI/API automation baselines ahead of Inventory v1 and `list_items`.
