---
type: Plan
title: Google Workspace driver implementation plan
description: Verify the SDK, build a scoped reader and exercise the full revision and withdrawal scenario offline.
---

# Google Workspace driver implementation plan

The [specification](SPEC.md) defines acceptance. Implementation has not started.

| # | Step | Status |
| --- | --- | --- |
| 1 | Scaffold the driver. Inventory the exact Drive and Docs operations, resolved dependencies and synthetic wire fixtures. Record compatibility findings in goal history. | done |
| 2 | Define schemas for identity, scope, revisions, eligibility, checkpoints and errors. Define the service and injectable transport. | done |
| 3 | Exercise the resolved SDK against fixtures. Wrap compatible reads and isolate any evidenced fallback. Test paging, retry delays and redaction. | done |
| 4 | Implement the scoped scan and tab-aware read. Test exclusions and changes during hydration. | done |
| 5 | Implement incremental reads and rescan recovery. Test replay, interrupted pages, scope mismatch and loss of access. | done |
| 6 | Run the Friday-to-Thursday scenario through the public service. Verify withdrawal, record all acceptance results and follow the repository closure process. | done [Closing note](history/2026-12-15-driver.md#closing-note) |

## Current blocker

None for offline work. Benjamin requested a planning-only handoff. Live access is outside this goal.

## Choices

The [source inventory](../../explorations/knowledge-source-drivers/research/01-source-inventory.md)
identifies candidates. Step 1 must verify compatibility before choosing implementations.
