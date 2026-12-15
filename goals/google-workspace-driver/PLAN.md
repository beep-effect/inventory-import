---
type: Plan
title: Google Workspace driver implementation plan
description: Verify the SDK, build a scoped reader and exercise the full revision and withdrawal scenario offline.
---

# Google Workspace driver implementation plan

The [specification](SPEC.md) defines acceptance. The [acceptance evidence](history/2026-12-15-driver.md) records the offline checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | Scaffold the driver. Inventory the exact Drive and Docs operations, resolved dependencies and synthetic wire fixtures. Record compatibility findings in goal history. | done |
| 2 | Define schemas for identity, scope, revisions, eligibility, checkpoints and errors. Define the service and injectable transport. | done |
| 3 | Exercise the resolved SDK against fixtures. Wrap compatible reads and isolate any evidenced fallback. Test paging, retry delays and redaction. | done |
| 4 | Implement the scoped scan and tab-aware read. Test exclusions and changes during hydration. | done |
| 5 | Implement incremental reads and rescan recovery. Test replay, interrupted pages, scope mismatch and loss of access. | done |
| 6 | Run the Friday-to-Thursday scenario through the public service. Verify withdrawal, record all acceptance results and follow the repository closure process. | done |

## Current blocker

None. Live Google access remains outside this goal.

## Choices

The [source inventory](../../explorations/knowledge-source-drivers/research/01-source-inventory.md)
identified the five reads exercised through Distilled. The existing core override stayed in place.

## Closing note

The [driver](../../packages/drivers/google-workspace/README.md) returns pages of document revisions
and IDs to withdraw. The synthetic caller could distinguish the Thursday correction from a replay
and withdraw the procedure after it moved. A caller must apply the page before advancing the
checkpoint. The driver does not store content or revoke downstream copies.
