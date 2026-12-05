---
type: Plan
title: Worktree local development plan
description: Prove concurrent Inventory worktrees, then extend the named HTTPS entry points to Taxonomy and previews.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks. The [two-worktree run](history/2026-12-05-two-worktrees.md) records their results.

| # | Step | Status |
| --- | --- | --- |
| 1 | Route both Alchemy worktrees through stable trusted HTTPS origins. Verify listener discovery, sign-in, live updates and preserved state. | done |
| 2 | Isolate Compose resources and wire each exporter on demand. Exercise both stacks together, failure recovery and independent shutdown. | done |
| 3 | Carry the proved convention to Taxonomy, previews and package-local entry points. Verify the app served at each origin. | done |
| 4 | Document agent commands, trust setup, endpoint discovery, resource lifetimes and the next-service pattern. Run the acceptance checks and record the results. | done |

## Closing note

Inventory and Taxonomy now publish checkout-specific HTTPS URLs through their ordinary dev and preview commands.
Each Inventory checkout can start its own telemetry project and discover new collector ports when that project
is recreated. The browser run confirmed that session cookies and imported items stayed with their checkout.
The collector restart discarded its old traces while the other checkout continued serving requests and exporting traces.
The [local development guide](../../docs/local-development.md) covers startup, trust setup and the steps for the next Docker service.
