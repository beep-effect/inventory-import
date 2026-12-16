---
type: Plan
title: Create or adopt a public module — plan
description: Extend create-package to update a module’s public paths and verify the resulting import in two package families.
---

# Create or adopt a public module

[Acceptance checks](SPEC.md#acceptance) define the evidence for each step.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Pin current creation behavior and both consumer fixtures. | Existing CLI and dry-run cases pass. | Nothing | done |
| 2 | Extract shared manifest policy and plan public path changes. | Exact, pattern, alias and nested-denial fixtures agree with existing laws. | 1 | todo |
| 3 | Add create and adopt with preview and explicit widening consent. | Preview matches writes. Refusals leave files untouched. | 2 | todo |
| 4 | Verify imports and roll back failed changes. | Both consumers type-check and private imports fail. Repeated adoption changes nothing. | 3 | todo |
| 5 | Document the command and record parity evidence for both downstream goals. | Attach test results, examples and the revision in history. | 4 | todo |
| 6 | Record results and remaining limitations in history, check the criteria, close the plan and merge the closeout. | After merge, `bun run beep goals done package-manifests` prints `goals/package-manifests: complete`. | 1–5 | todo |

## Current blocker

None. The creator keeps its package name argument. A separate --public-module flag avoids reserving the name module. Tests copy the two manifests into temporary repositories.
