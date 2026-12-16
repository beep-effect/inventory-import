---
type: Plan
title: Keep owned package manifests consistent — plan
description: Audit all workspaces, migrate owned manifests in reviewed batches and block regressions in CI.
---

# Keep owned package manifests consistent

[Acceptance checks](SPEC.md#acceptance) define the evidence for each step.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Enumerate workspaces and classify owners with the shared policy. | Reconcile counts, paths, exemptions and current drift. | Creator parity | done [inventory](history/2026-12-16-inventory.md) |
| 2 | Add check, preview and scoped repair. | Negative tests and repeated runs prove preservation and deterministic diagnostics. | 1 | done [proof](history/2026-12-16-rollout.md) |
| 3 | Review ambiguous cases and migrate owned families in batches. | Record each diff, package count, reviewer findings and rollback commit. | 2 | done [proof](history/2026-12-16-rollout.md) |
| 4 | Verify the baseline and enable the CI gate. | Zero owned drift, a clean second pass and a negative CI fixture. | 3 | done [proof](history/2026-12-16-rollout.md) |
| 5 | Update creation, maintenance and CI guidance. | Published commands match CLI help and the final hosted run passes. | 4 | doing |
| 6 | Record results and remaining limitations in history, check the criteria, close the plan and merge the closeout. | After merge, `bun run beep goals done manifest-enforcement` prints `goals/manifest-enforcement: complete`. | 1–5 | todo |

## Current blocker

Wait for the merged [two-family parity proof](../package-manifests/PLAN.md) before migrating any workspace.
