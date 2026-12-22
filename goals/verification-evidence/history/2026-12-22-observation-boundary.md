---
type: History
title: First coverage after the shared checker restart
description: How to read the December 22 cancellations and where the two diagnostic windows can begin.
---

# First coverage after the shared checker restart

The [December 22 exception and first reply](../../back-pressure/history/2026-12-22-checker-rollout.md)
apply to both pilot receipts and the diagnostic comparison. Any overlapping reading
must report the 22 bypass merges at 03:09:44–03:11:14 UTC and the subsequent
cancellations by category. A cancelled push supplies no passing verification receipt.
Keep missing evidence distinct from a failed pilot. Report any partial work separately
from ordinary queue latency and exclude cancellations from refusal counts.

The first confirmed shared reply began at 03:15:37.209 UTC. The rollout probes
precede the proposed baseline. With continuous coverage, read December 23–30 UTC
using `bun run beep check pressure --since 2026-12-23T00:00:00Z --until 2026-12-30T00:00:00Z --json`.
Require a complete census and ordinary useful observations. After the matched replay
and earlier placement, start a fresh seven days at the next UTC midnight.
December 30 through January 6 is possible only if the intervention is ready at the
boundary. Each window includes its start and excludes its end. Keep the
[restart rule](2026-12-21-placement-window.md) for any coverage break.

Check the [DankStation quiet window](../../back-pressure/history/2026-12-22-checker-rollout.md#dankstation-quiet-window)
before comparing the two samples. This lane received notice at 03:17:07 UTC
on December 22. If the restriction overlaps a window, report the affected
period and verify comparable workload and coverage before claiming a speedup.
