---
type: Decision
title: "Elect one worker per membership and upgrade its database before accepting work"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Use an exclusive Web Lock, scoped messages and bundled migrations in the elected worker"
  - "Let each tab open its own PGlite connection to the same IndexedDB storage"
  - "Route SQL through a shared worker proxy while each tab owns transactions and replay"
recommended: "Use an exclusive Web Lock, scoped messages and bundled migrations in the elected worker"
answer: "Use an exclusive Web Lock, scoped messages and bundled migrations in the elected worker"
---

# Elect one worker per membership and upgrade its database before accepting work

## Question

How do two tabs keep one database owner when the active tab closes during a write or an upgrade?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. One dedicated worker holds an exclusive Web Lock for the scoped database. Other tabs use typed, scoped messages. The owner starts the engine, runs ordered migrations from the bundle, then creates one transaction and delivery path. Permit WebAssembly compilation only in the database worker’s effective response policy.

## Rationale

The [two-browser trial](../research/02-one-writer.md) recovered the acknowledged edit and discarded the half-written one. Per-tab connections compete over the same storage. An SQL proxy with separate transaction managers leaves replay ownership and atomicity unresolved. Keep command IDs, tab ordering and a generation check when transferring ownership. A stopped owner’s delayed replies have no effect.

A failed migration or incompatible shell locks the database for recovery. Never drop private tables. An unsupported browser keeps the online path. The [package boundary](../../ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md) keeps the raw connection and filesystem loaders out of screens.

## Reverse

Replace the election mechanism only after proving single ownership, interrupted migration, late replies and atomic recovery in supported browsers. Remove worker-only permissions if no longer used.
