---
type: Decision
title: "Versions use release identity plus per-surface compatibility identities"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Release identity plus per-surface compatibility identities"
  - "One coordinated app version across all surfaces"
recommended: "Release identity plus per-surface compatibility identities"
answer: "Release identity plus per-surface compatibility identities"
---

# Versions use release identity plus per-surface compatibility identities

## Question

[Report 01](../research/01-surface-inventory.md) inventoried this repository's active CLIs, MCP servers, wire contracts, HTTP routes, and Model RPC operations. How should versions identify compatibility across these surfaces?

## Answer

Release identity plus per-surface compatibility identities. Benjamin chose; the agent recommended the same. The release version identifies the shipped app and inventory CLI build, while declared machine interfaces carry explicit compatibility identities (CLI command/output contract revision, MCP server/tool contract revision beside protocol negotiation, durable format revision with reader support, and major HTTP/Model RPC contract revisions where parallel versions are needed). Existing HTTP v1 paths stay usable within their support window, and private co-built types use repository revision and compile checks until crossing an independent rollout or storage boundary.

## Rationale

Decoupling per-surface compatibility identities from the app release version avoids forcing coordinated upgrades across older browsers, enrolled agents, MCP clients, and persisted durable records while still keeping one clear release identity for deployments.

- **Rejected — One coordinated app version across all surfaces:** Simpler to stamp, but imposes heavy flag-day upgrade coordination on independent consumers and persisted formats.

## How to reverse

Record a new decision collapsing surface compatibility identities into a single coordinated app release version.
