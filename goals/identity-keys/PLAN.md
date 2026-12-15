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
| 5 | Run the acceptance checks, record results and remaining exclusions in history, then close through the normal goal process. | doing |

## Starting evidence and blocker

No open design question. Implementation has not started. The [reader](../../packages/tooling/tool/cli/src/commands/Laws/internal/identityCode.ts)
currently requires a literal in `requestContextSeen`. Inspect `serviceRule` and `isReferenceMaker` alongside
[chain recognition](../../packages/tooling/tool/cli/src/commands/Laws/internal/identityChains.ts).
The [bypass tests](../../packages/tooling/tool/cli/test/IdentityBypass.test.ts) should continue rejecting
a two-part id in a request context. Add a positive case for the dedicated method and refusals for raw keys,
a changed segment on either actor and a wrong class. A clean census alone cannot establish coverage of syntax
the reader misses.

Use the [exposure study](../../explorations/identity/research/04-stored-and-wire-exposure.md) to locate
restoration paths. Test old payloads independently of the new composer so the same mistake cannot change
both the expected and actual key. Stop a migration that changes any existing key and record the mismatch.
