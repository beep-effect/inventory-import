---
type: History
title: Inventory read support register
description: Hosted deployments, pinned decoders and verification of the Items member query and MCP tool.
---

# Support register


Both app builds report 0.6.1. These were temporary hosted deployments. No production release is inferred from
that version. The two previews share one query contract and the two plugin trials share one tool contract.
Retain both ends even when the source agrees. A support decision is required to retire either.

| Surface | Oldest supported | Previous deployed at capture | Contract and examples |
| --- | --- | --- | --- |
| CatalogMemberApi.ItemsPage revision 1 | [First successful Move 4 preview](https://api.github.com/repos/beep-effect/inventory-import/deployments/8561687295), `4f554977b6` | [Final Move 4 preview](https://api.github.com/repos/beep-effect/inventory-import/deployments/8564085337), `0e36bb0a0c` | [Member queries, ItemPage and refusals](../../../apps/inventory/test/server/supported/page.ts), [generated RPC inventory](../../../apps/inventory/test/server/supported/items-page.json) |
| POST /mcp server 1, list_items 1, protocol 2025-06-18 | [First proven hosted caller](https://github.com/beep-effect/inventory-import/actions/runs/48741401651), `d3f63a8736` | [Latest successful hosted trial](https://github.com/beep-effect/inventory-import/actions/runs/48962861847), `0d204bb9d0` | [Discovery, trial decoders, calls and replies](../../../apps/inventory/test/server/supported/mcp.ts) |

Move 4 removed both Items HTTP reads. The browser sends an empty search string on first visit. It may omit
`atLeast`. Generate the inventory from the registered RPC payload, success, rejection and session schemas.
Replay the confirmed import as Marcus and Tom. The independent MCP trial sends discovery and calls through
the mounted route with temporary grants. The rollback test runs the CLI against retained HTTP replies.
The fixtures contain synthetic records only. A passing preview deployment establishes the revision, while
the local tests establish the exchanges. Neither implies the previews still exist.

## Required comparison

The [CI plan](../../../.github/workflows/ci.yml) runs both suites on every pull request and merge group before
the required Check, test and build result. Git reads the approved blobs from the tested merge's first parent
or the queue event's base SHA. A modification, deletion or type change fails before loading any fixtures.
The first PR introduces the register. Add future contracts as new test modules under the supported directory
with their own fixtures. Both Vitest projects collect that directory alongside the original trials.

A temporary Git index held the staged register as the approved tree. An unchanged tree passed. Substituting
an empty JSON object for the inventory and deleting it each returned 1. Removing the MCP generator from
the index made the required path check return 1. The working tree was unchanged by these probes.
