---
type: Plan
title: "inventory-read-compatibility, plan"
description: Support register, pinned baselines, directional comparator tests, and required CI gate for CatalogMemberApi.ItemsPage and POST /mcp list_items.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The [versioning brief](../../explorations/versioning/BRIEF.md)
and [the Items query decision](../../explorations/versioning/decisions/2026-12-15-protect-catalog-member-items-page.md)
identify the reads and the caller versions to support.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Record the support register (oldest supported + previous deployed revisions) and capture synthetic credential-stripped request, reply, refusal, and tenant-isolation baselines plus old caller decoders for `CatalogMemberApi.ItemsPage` and `POST /mcp` (`list_items`). | Verify the retired routes in [ApiSurface.test.ts](../../apps/inventory/test/server/ApiSurface.test.ts) and replay both reads in `Imports.slow.test.ts` and `TrialMcp.slow.test.ts`. | PR #1805 merged | done [register](history/2026-12-15-support-register.md) |
| 2 | Implement inventory generators, directional compatibility runner (including reverse rollback pairing where applicable, exact cost/null assertions, tolerant vs strict decoder controls, and breaking probes). | Compatibility test suite passes compatible controls and rejects every planted breaking probe with exact diagnostics. | 1 | done |
| 3 | Enforce the baseline comparison in PR and merge-queue CI loading approved baselines independently of candidate edits, and prove same-PR snapshot modifications cannot mask breaks. | CI job runs required checks and rejects planted breaks + tampering controls cleanly. | 2 | done |
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done inventory-read-compatibility`. | CI green and `bun run beep goals done inventory-read-compatibility` prints `goals/inventory-read-compatibility: complete`. | 1–3 | done |

## Closing note

[PR #1829](https://github.com/beep-effect/inventory-import/pull/1829) merged as `f462562d19`. It added
the [support register](history/2026-12-15-support-register.md), old caller decoders and tests for both
deployment directions. The register covers hosted previews and plugin trials. It records the revisions
separately because the same app version can identify several deployments.

Move 4 retired both Items HTTP reads. The browser calls `CatalogMemberApi.ItemsPage` with an empty search
string on first visit and may omit the consistency receipt. The tests exercise that request alongside
`list_items`, including exact costs, nulls, refusals and reads across tenant boundaries.

All 24 fast tests and five slow tests passed locally. All 31 hosted checks passed on the implementation
head. The [CI workflow](../../.github/workflows/ci.yml) checks retained fixtures against the base commit
before running the callers. The register records how a changed snapshot, a deleted baseline and a missing
generator each failed the comparison.
