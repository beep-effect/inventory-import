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
| 5 | Update creation, maintenance and CI guidance. | Published commands match CLI help and the final hosted run passes. | 4 | done [proof](history/2026-12-16-acceptance.md) |
| 6 | Record results and remaining limitations in history, check the criteria, close the plan and merge the closeout. | After merge, `bun run beep goals done manifest-enforcement` prints `goals/manifest-enforcement: complete`. | 1–5 | done [proof](history/2026-12-16-acceptance.md) |

## Closing note

[PR #2054](https://github.com/beep-effect/inventory-import/pull/2054) merged as `392099943f`.
All 114 owned workspaces passed the manifest check. The three vendor workspaces retain 58 public
surface findings for upstream review. A second repair wrote no files.

The [acceptance record](history/2026-12-16-acceptance.md) links the inventory, reviewed batches,
failure and recovery fixture, hosted checks and remaining limitations.
