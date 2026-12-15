---
type: Plan
title: "inventory-read-compatibility, plan"
description: Support register, pinned baselines, directional comparator tests, and required CI gate for GET /api/v1/items/page and POST /mcp list_items.
---

# Plan

The [specification](SPEC.md) gives the acceptance checks. The [versioning brief](../../explorations/versioning/BRIEF.md)
and [the HTTP target update](../../explorations/versioning/decisions/2026-12-15-update-http-target-to-items-page-and-graduate.md)
set the baseline pair and launch gate.

| # | Step | Proof | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | Record the support register (oldest supported + previous deployed revisions) and capture synthetic credential-stripped request, reply, refusal, and tenant-isolation baselines plus old caller decoders for `GET /api/v1/items/page` and `POST /mcp` (`list_items`). | Register and baseline fixtures verify live/route parity against [ApiSurface.test.ts](../../apps/inventory/test/server/ApiSurface.test.ts), `Imports.slow.test.ts`, and `TrialMcp.slow.test.ts`. | PR #1805 merged | done [register](history/2026-12-15-support-register.md) |
| 2 | Implement inventory generators, directional compatibility runner (including reverse rollback pairing where applicable, exact cost/null assertions, tolerant vs strict decoder controls, and breaking probes). | Compatibility test suite passes compatible controls and rejects every planted breaking probe with exact diagnostics. | 1 | done |
| 3 | Enforce the baseline comparison in PR and merge-queue CI loading approved baselines independently of candidate edits, and prove same-PR snapshot modifications cannot mask breaks. | CI job runs required checks and rejects planted breaks + tampering controls cleanly. | 2 | done |
| 4 | Close the goal in its own pull request: update `SPEC.md` `status: done`, check every Acceptance box, add the closing note, merge through the gate, and confirm `bun run beep goals done inventory-read-compatibility`. | CI green and `bun run beep goals done inventory-read-compatibility` prints `goals/inventory-read-compatibility: complete`. | 1–3 | done [closing note](SPEC.md#closing-note) |

## Current blocker

Launch waits on PR #1805 (`alchemy-domain-uptake` Move 4 Items screens) merging to `main` so the Items HTTP surface settles before capturing baselines.
