---
type: Plan
title: "catalog-boundary-diagnostics, plan"
description: Pilot generated package-local Oxlint overrides in catalog domain with setup/manifest triggers and live editor verification.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The [architectural-boundaries brief](../../explorations/architectural-boundaries/BRIEF.md)
sets the scope and live editor verification matrix.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Extract shared classification/permission helpers from `Boundaries.check.ts` and implement the deterministic, idempotent Oxlint override generator for `packages/catalog/domain` (exact denied names + subpath patterns, source and test TypeScript). | Unit tests confirm sorted denied entries, root config extension, exact-match/subpath coverage, and zero disk writes on identical second runs. | Nothing | done |
| 2 | Wire override generation into workspace setup and manifest/classification change triggers with LSP config notification and watch-loop prevention. | Automated trigger tests verify setup generation, manifest rename recomputation, LSP notification firing only on byte changes, and no self-trigger loop. | 1 | done |
| 3 | Execute the live editor verification matrix in a single un-restarted editor session (`usage-domain` -> `metering-domain` rename round trip, source + test files, allowed neighbor/lookalike controls, withheld-refresh CI law control) and record timings/versions in `history/`. | Recorded `history/` receipt with exact editor, extension, language server versions, buffer diagnostics, setup/refresh vs lint timings, and withheld-refresh `laws boundaries` refusal. | 2 | done |
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done catalog-boundary-diagnostics`. | CI green and `bun run beep goals done catalog-boundary-diagnostics` prints `goals/catalog-boundary-diagnostics: complete`. | 1–3 | todo |

## Current blocker

None.
