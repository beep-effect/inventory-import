---
type: Brief
title: Named local development in independent worktrees
description: Deliver the Portless default for Inventory, Taxonomy and their previews, with private telemetry that an agent can start on demand.
---

# Named local development in independent worktrees

## Problem

An agent can start a working Inventory stack or a Portless Vite preview today. The default Alchemy command has no named origin, and two copies of the telemetry commands target the same Docker project. An agent needs to know which app and which traces belong to the checkout it is working in. [Audit](research/01-local-startup.md)

## Appetite

One implementation goal, `worktree-local-dev`. Deliver [both apps, local previews and telemetry](decisions/2026-12-05-two-apps-and-telemetry.md). Prove one complete path with two Inventory worktrees before extending the pattern to Taxonomy. Document how the next real Docker service joins it.

## Sketch

- Ordinary dev gives the current app a [trusted HTTPS origin](decisions/2026-12-05-trusted-local-https.md). The name belongs to [the checkout](decisions/2026-12-05-worktree-identity.md) and stays valid across restarts, branch switches and detached HEADs. Distinguish apps, previews and Grafana so starting one cannot displace another.
- Keep Inventory’s Alchemy site and model Workers, persistent data and live updates. Keep Taxonomy’s index-generation step. Report the actual public URL to the human or agent.
- An agent requests [telemetry on demand](decisions/2026-12-05-telemetry-starts-on-demand.md). Target one Compose project per checkout, use Docker-assigned loopback ports and discover the actual bindings. Give Grafana a named route and wire the checkout’s app exporter to its collector automatically. Native service clients use their own protocol. An ordinary app start works without Docker.
- Scope start, readiness, retry, logs and teardown to that checkout. Preserve Inventory data across restarts and the telemetry command’s current disposable-data lifecycle. Workstation trust setup uses the established privilege wrapper. An agent can start and stop its apps without taking down the shared proxy.

## Rabbit holes

Alchemy chooses its listener. Prove that Portless reaches the correct Worker after a port collision and that auth sees the intended origin. Exercise the browser cookie, HMR and cross-tab update paths. Check coexistence with an existing HTTP Portless route before choosing a proxy listener or changing trust. If the desired TLS listener is occupied, surface the conflict and preserve the existing service. A dynamic collector binding must refresh on restart. A failed start or orphaned alias must only clean up resources demonstrably owned by that checkout.

## No-gos

Production and hosted previews are outside this local rollout. Shared telemetry storage and an extensible Docker-service framework are outside the first goal. A concrete second service can reopen the framework question.

## Map

| Slice of worktree-local-dev | Starting point and proof |
| --- | --- |
| First vertical slice | [Root scripts](../../package.json), [local Alchemy stack](../../packages/infra/src/InventoryLocal.stack.ts), [telemetry command](../../apps/inventory/cli/src/commands/Telemetry/Telemetry.command.ts), [Compose](../../apps/inventory/telemetry/compose.yaml). NET-NEW checkout identity, routing, endpoint discovery and ownership checks. Run two checkouts, verify distinct items and traces at their respective origins, stop one and keep the other serving. |
| App and preview entry points | [Inventory scripts](../../apps/inventory/package.json), [Taxonomy scripts](../../apps/taxonomy/package.json). Verify both apps and previews return the correct content on separate named origins. |
| Agent workflow | [Agent guide](../../docs/agents.md), [skill inventory](../../.agents/skills/README.md). NET-NEW instructions for finding URLs, enabling telemetry, checking health and adding a service with private resources. |
| Later, when another Docker dependency actually lands | Apply the documented conventions to its native clients and data lifetime. Revisit shared tooling if the second implementation repeats the first. |
