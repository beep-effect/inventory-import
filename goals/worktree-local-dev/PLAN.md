---
type: Plan
title: Worktree local development plan
description: Prove concurrent Inventory worktrees, then extend the named HTTPS entry points to Taxonomy and previews.
---

# Plan

Implementation is ready to start. The [specification](SPEC.md) names the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | Route both Alchemy worktrees through stable trusted HTTPS origins. Verify listener discovery, sign-in, live updates and preserved state. | done |
| 2 | Isolate Compose resources and wire each exporter on demand. Exercise both stacks together, failure recovery and independent shutdown. | doing |
| 3 | Carry the proved convention to Taxonomy, previews and package-local entry points. Verify the app served at each origin. | done |
| 4 | Document agent commands, trust setup, endpoint discovery, resource lifetimes and the next-service pattern. Run the acceptance checks and record the results. | doing |
