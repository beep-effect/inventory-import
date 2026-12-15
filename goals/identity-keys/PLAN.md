---
type: Plan
title: Service key enforcement plan
description: Establish coverage, add a typed request context key, and migrate the two persisted declarations under one law.
---

# Service key enforcement

The [specification](SPEC.md) records the request, acceptance checks and four decisions.

| # | Step | Status |
| --- | --- | --- |
| 1 | Settle ownership, key shapes, shorthand and coverage. Record the compiler probe. | done |
| 2 | Compare the census with an independent inventory. Trace each constructor to its defining module and identify missed forms, exclusions and foreign keys. | done |
| 3 | Add the typed requestContext method and type and runtime tests in the identity package. Pin historical keys in both domains. | done |
| 4 | Extend the existing law and repair path, migrate both actors and any uncovered declarations, and update guidance in the same change. | done |
| 5 | Run the acceptance checks, record results and remaining exclusions in history, then close through the normal goal process. | done |

## Closing note

[PR #1806](https://github.com/beep-effect/inventory-import/pull/1806) merged as `951d542948`.
Ordinary services use `$I.id`. Both actor declarations use `$I.requestContext("Actor", "CurrentActor")`
and retain their original package-specific keys. The [inventory and acceptance results](history/2026-12-15-service-inventory.md)
cover the exclusions, the two forwarding adapters added during integration and the compatibility tests.

The [compiler probe](../../explorations/identity/decisions/2026-12-15-keep-id-over-template-tags.md)
records why the tagged template stays retired. Reconsider it when the compiler preserves the literal key
and rejects invalid names. No implementation steps remain.
