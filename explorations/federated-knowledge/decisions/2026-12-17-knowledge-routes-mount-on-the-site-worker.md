---
type: Decision
title: "The knowledge routes and read-only MCP mount on the site Worker"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/knowledge-surfaces
options:
  - "Site Worker, beside McpItems"
  - "Public route on apps/model"
recommended: "Site Worker, beside McpItems"
answer: "Site Worker, beside McpItems"
governs:
  - apps/inventory/src/server/Knowledge.layer.ts
  - packages/knowledge/host/src/Knowledge.mcp.ts
---

# The knowledge routes and read-only MCP mount on the site Worker

## Question

[The architecture](../design/01-architecture.md#open-for-benjamin) left open where goal 2 mounts
`Knowledge.http.ts` (`Propose`, `Accept`, `Reject`, `Withdraw` and the read-only MCP tools).

## Answer

Site Worker, beside McpItems. I chose; the agent recommended the same. The site Worker already has a public address
and serves the read-only items MCP route (`packages/access/host/src/McpItems.http.ts`), and an `app` may import a
context host's `.http.ts`, as `App.layer.ts` does for `AccessHttp` and `CatalogHttp`. `apps/model` keeps no public
address of its own.

- **Rejected: Public route on apps/model.** It would add a second public Worker surface to secure and deploy.

## How to reverse

Record a new decision that moves the routes; `apps/knowledge` (goal 3) may take the signing page over as the brief says.
